use super::diff::{
    build_hunk_patch, build_selected_patch, read_file_diff, DiffLineKind, FileDiff, LineRef,
};
use std::collections::HashSet;
use super::{run_git, run_git_bytes, GitError, GitResult};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitResult {
    pub hash: String,
    pub subject: String,
}

pub fn stage_file(repo: &str, path: &str) -> GitResult<()> {
    run_git(repo, &["add", "--", path])?;
    Ok(())
}

pub fn stage_all(repo: &str) -> GitResult<()> {
    run_git(repo, &["add", "-A"])?;
    Ok(())
}

pub fn unstage_file(repo: &str, path: &str) -> GitResult<()> {
    match run_git(repo, &["restore", "--staged", "--", path]) {
        Ok(_) => Ok(()),
        Err(err) => {
            // 还没有任何提交时 HEAD 不存在，restore 会失败；退化为从 index 移除。
            if err.stderr.contains("could not resolve HEAD") || err.message.contains("HEAD") {
                run_git(repo, &["rm", "--cached", "--", path])?;
                Ok(())
            } else {
                Err(err)
            }
        }
    }
}

pub fn unstage_all(repo: &str) -> GitResult<()> {
    match run_git(repo, &["reset", "-q", "HEAD", "--"]) {
        Ok(_) => Ok(()),
        Err(err) => {
            if err.message.contains("HEAD") {
                run_git(repo, &["rm", "-r", "--cached", "--", "."])?;
                Ok(())
            } else {
                Err(err)
            }
        }
    }
}

/// 暂存/取消暂存单个 hunk。
/// - `staged = false`：从工作区 diff 取 hunk，正向应用到 index；
/// - `staged = true`：从 index diff 取 hunk，反向应用（即取消暂存）。
pub fn toggle_hunk(
    repo: &str,
    path: &str,
    hunk_index: usize,
    expected_header: &str,
    staged: bool,
) -> GitResult<()> {
    let diff = read_file_diff(repo, path, staged)?;

    let hunk = diff
        .hunks
        .get(hunk_index)
        .ok_or_else(|| GitError::new("该改动块已不存在，请刷新后重试"))?;

    // 前端看到的内容和现在重新读取的如果对不上，宁可报错也不要暂存错东西。
    if !expected_header.is_empty() && hunk.header != expected_header {
        return Err(GitError::new("文件内容已变化，请刷新后重试"));
    }

    let patch = build_hunk_patch(&diff, hunk_index)
        .ok_or_else(|| GitError::new("无法重建该改动块"))?;

    let mut args: Vec<&str> = vec![
        "apply",
        "--cached",
        "--recount",
        "--whitespace=nowarn",
    ];
    if staged {
        args.push("--reverse");
    }
    args.push("-");

    run_git_bytes(repo, &args, Some(&patch))?;
    Ok(())
}

/// 丢弃工作区里某个文件的未暂存改动。
/// 已跟踪文件恢复为 index 版本；未跟踪文件直接从磁盘删除。
pub fn discard_file(repo: &str, path: &str) -> GitResult<()> {
    if path.trim().is_empty() {
        return Err(GitError::new("文件路径为空"));
    }

    let tracked = run_git(repo, &["ls-files", "--error-unmatch", "--", path]).is_ok();
    if tracked {
        run_git(repo, &["restore", "--worktree", "--", path])?;
    } else {
        run_git(repo, &["clean", "-f", "-d", "--", path])?;
    }
    Ok(())
}

/// 暂存/取消暂存任意选中的行。
/// - `staged = false`：从工作区 diff 取行，正向应用到 index；
/// - `staged = true`：从 index diff 取行，重建一个正向补丁把 index 恢复到目标内容。
pub fn toggle_lines(repo: &str, path: &str, refs: &[LineRef], staged: bool) -> GitResult<()> {
    if refs.is_empty() {
        return Err(GitError::new("没有选中任何行"));
    }

    let diff = read_file_diff(repo, path, staged)?;

    // 新文件的所有行都被取消暂存时，把文件整体移出 index，
    // 否则会在 index 里留下一个空文件。
    if staged && is_new_file(&diff) && selects_all_added_lines(&diff, refs) {
        return unstage_file(repo, path);
    }

    let patch = build_selected_patch(&diff, refs, staged)
        .ok_or_else(|| GitError::new("选中的行里没有可暂存的新增/删除内容"))?;

    run_git_bytes(
        repo,
        &["apply", "--cached", "--recount", "--whitespace=nowarn", "-"],
        Some(&patch),
    )?;
    Ok(())
}

fn is_new_file(diff: &FileDiff) -> bool {
    diff.header_lines
        .iter()
        .any(|line| line.starts_with("new file mode"))
}

fn selects_all_added_lines(diff: &FileDiff, refs: &[LineRef]) -> bool {
    let selected: HashSet<(usize, usize)> = refs.iter().map(|r| (r.hunk, r.line)).collect();
    let mut any = false;
    for hunk in &diff.hunks {
        for (index, line) in hunk.lines.iter().enumerate() {
            match line.kind {
                DiffLineKind::Add => {
                    any = true;
                    if !selected.contains(&(hunk.index, index)) {
                        return false;
                    }
                }
                DiffLineKind::Del => return false,
                _ => {}
            }
        }
    }
    any
}

/// 重置的三种模式，与 `git reset --soft/--mixed/--hard` 一一对应。
#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ResetMode {
    Soft,
    Mixed,
    Hard,
}

/// 把当前分支重置到指定提交。之后的提交从分支上消失，但仍在 reflog 里。
pub fn reset_to(repo: &str, hash: &str, mode: ResetMode) -> GitResult<()> {
    if hash.is_empty() || hash.starts_with('-') {
        return Err(GitError::new("无效的提交"));
    }

    let flag = match mode {
        ResetMode::Soft => "--soft",
        ResetMode::Mixed => "--mixed",
        ResetMode::Hard => "--hard",
    };
    // 末尾的 `--` 避免同名的文件路径被当成 reset 的目标
    run_git(repo, &["reset", flag, hash, "--"])?;
    Ok(())
}

pub fn commit(repo: &str, message: &str, amend: bool) -> GitResult<CommitResult> {
    if message.trim().is_empty() {
        // 留空就用 git 现成的信息：合并冲突后用 .git/MERGE_MSG，
        // 遴选冲突后用原提交信息（--no-edit 不会弹编辑器）。
        let mut args: Vec<&str> = vec!["commit", "--no-edit"];
        if amend {
            args.push("--amend");
        }
        run_git(repo, &args)?;
    } else {
        let mut args: Vec<&str> = vec!["commit", "-F", "-"];
        if amend {
            args.push("--amend");
        }
        run_git_bytes(repo, &args, Some(message.as_bytes()))?;
    }

    let out = run_git(repo, &["log", "-1", "--format=%h%n%s"])?;
    let mut lines = out.lines();
    Ok(CommitResult {
        hash: lines.next().unwrap_or_default().to_string(),
        subject: lines.next().unwrap_or_default().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn init_repo(dir: &std::path::Path) {
        std::fs::create_dir_all(dir).unwrap();
        let run = |args: &[&str]| {
            let status = std::process::Command::new("git")
                .arg("-C")
                .arg(dir)
                .args(["-c", "user.name=Test", "-c", "user.email=test@example.com"])
                .args(args)
                .status()
                .unwrap();
            assert!(status.success(), "git {args:?} failed");
        };
        run(&["init", "-q", "-b", "main"]);
    }

    #[test]
    fn stages_only_selected_hunk() {
        let dir = std::env::temp_dir().join(format!("firefly-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        init_repo(&dir);

        let file = dir.join("file.txt");
        let original: String = (1..=30).map(|i| format!("line {i}\n")).collect();
        std::fs::write(&file, &original).unwrap();
        let repo = dir.to_str().unwrap();
        stage_file(repo, "file.txt").unwrap();
        // 直接调用 git commit 避免依赖用户全局配置
        std::process::Command::new("git")
            .arg("-C")
            .arg(&dir)
            .args(["-c", "user.name=T", "-c", "user.email=t@e.com", "commit", "-qm", "init"])
            .status()
            .unwrap();

        let modified: String = (1..=30)
            .map(|i| match i {
                3 => "LINE THREE\n".to_string(),
                25 => "LINE TWENTYFIVE\n".to_string(),
                _ => format!("line {i}\n"),
            })
            .collect();
        std::fs::write(&file, modified).unwrap();

        let diff = read_file_diff(repo, "file.txt", false).unwrap();
        assert_eq!(diff.hunks.len(), 2);
        toggle_hunk(repo, "file.txt", 0, &diff.hunks[0].header, false).unwrap();

        let staged = read_file_diff(repo, "file.txt", true).unwrap();
        assert_eq!(staged.hunks.len(), 1);
        assert!(staged.hunks[0].lines.iter().any(|l| l.text == "LINE THREE"));

        let unstaged = read_file_diff(repo, "file.txt", false).unwrap();
        assert_eq!(unstaged.hunks.len(), 1);
        assert!(unstaged.hunks[0].lines.iter().any(|l| l.text == "LINE TWENTYFIVE"));

        // 反向取消暂存
        toggle_hunk(repo, "file.txt", 0, &staged.hunks[0].header, true).unwrap();
        assert!(read_file_diff(repo, "file.txt", true).unwrap().hunks.is_empty());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn stages_and_unstages_only_selected_lines() {
        use crate::git::diff::DiffLineKind;

        let dir = std::env::temp_dir().join(format!("firefly-lines-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        init_repo(&dir);

        let file = dir.join("file.txt");
        let original: String = (1..=10).map(|i| format!("line {i}\n")).collect();
        std::fs::write(&file, &original).unwrap();
        let repo = dir.to_str().unwrap();
        stage_file(repo, "file.txt").unwrap();
        std::process::Command::new("git")
            .arg("-C")
            .arg(&dir)
            .args(["-c", "user.name=T", "-c", "user.email=t@e.com", "commit", "-qm", "init"])
            .status()
            .unwrap();

        // 3 和 5 两处改动落在同一个 hunk 里
        let modified: String = (1..=10)
            .map(|i| match i {
                3 => "LINE THREE\n".to_string(),
                5 => "LINE FIVE\n".to_string(),
                _ => format!("line {i}\n"),
            })
            .collect();
        std::fs::write(&file, modified).unwrap();

        let diff = read_file_diff(repo, "file.txt", false).unwrap();
        assert_eq!(diff.hunks.len(), 1, "两处改动应在同一个 hunk");

        let mut refs = Vec::new();
        for (index, line) in diff.hunks[0].lines.iter().enumerate() {
            let hit = match line.kind {
                DiffLineKind::Del => line.text == "line 3",
                DiffLineKind::Add => line.text == "LINE THREE",
                _ => false,
            };
            if hit {
                refs.push(LineRef { hunk: 0, line: index });
            }
        }
        assert_eq!(refs.len(), 2);

        toggle_lines(repo, "file.txt", &refs, false).unwrap();

        let staged = read_file_diff(repo, "file.txt", true).unwrap();
        let staged_changes: Vec<&str> = staged
            .hunks
            .iter()
            .flat_map(|h| h.lines.iter())
            .filter(|l| matches!(l.kind, DiffLineKind::Add | DiffLineKind::Del))
            .map(|l| l.text.as_str())
            .collect();
        assert!(staged_changes.contains(&"LINE THREE"));
        assert!(!staged_changes.contains(&"LINE FIVE"));

        let unstaged = read_file_diff(repo, "file.txt", false).unwrap();
        let unstaged_changes: Vec<&str> = unstaged
            .hunks
            .iter()
            .flat_map(|h| h.lines.iter())
            .filter(|l| matches!(l.kind, DiffLineKind::Add | DiffLineKind::Del))
            .map(|l| l.text.as_str())
            .collect();
        assert!(unstaged_changes.contains(&"LINE FIVE"));
        assert!(!unstaged_changes.contains(&"LINE THREE"));

        // 反向：把刚暂存的那两行取消暂存
        let mut staged_refs = Vec::new();
        for (hunk_index, hunk) in staged.hunks.iter().enumerate() {
            for (index, line) in hunk.lines.iter().enumerate() {
                let hit = match line.kind {
                    DiffLineKind::Del => line.text == "line 3",
                    DiffLineKind::Add => line.text == "LINE THREE",
                    _ => false,
                };
                if hit {
                    staged_refs.push(LineRef { hunk: hunk_index, line: index });
                }
            }
        }
        assert_eq!(staged_refs.len(), 2);
        toggle_lines(repo, "file.txt", &staged_refs, true).unwrap();

        assert!(read_file_diff(repo, "file.txt", true).unwrap().hunks.is_empty());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn discards_tracked_changes_and_untracked_files() {
        let dir = std::env::temp_dir().join(format!("firefly-discard-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        init_repo(&dir);

        let repo = dir.to_str().unwrap();
        std::fs::write(dir.join("tracked.txt"), "original\n").unwrap();
        stage_file(repo, "tracked.txt").unwrap();
        std::process::Command::new("git")
            .arg("-C")
            .arg(&dir)
            .args(["-c", "user.name=T", "-c", "user.email=t@e.com", "commit", "-qm", "init"])
            .status()
            .unwrap();

        std::fs::write(dir.join("tracked.txt"), "modified\n").unwrap();
        std::fs::write(dir.join("untracked.txt"), "temp\n").unwrap();

        discard_file(repo, "tracked.txt").unwrap();
        // core.autocrlf=true 时检出会变成 CRLF，归一化后比较
        let restored = std::fs::read_to_string(dir.join("tracked.txt"))
            .unwrap()
            .replace("\r\n", "\n");
        assert_eq!(restored, "original\n");

        discard_file(repo, "untracked.txt").unwrap();
        assert!(!dir.join("untracked.txt").exists());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn unstaging_all_lines_of_new_file_removes_it_from_index() {
        let dir = std::env::temp_dir().join(format!("firefly-newfile-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        init_repo(&dir);

        let repo = dir.to_str().unwrap();
        std::fs::write(dir.join("base.txt"), "base\n").unwrap();
        stage_file(repo, "base.txt").unwrap();
        std::process::Command::new("git")
            .arg("-C")
            .arg(&dir)
            .args(["-c", "user.name=T", "-c", "user.email=t@e.com", "commit", "-qm", "init"])
            .status()
            .unwrap();

        std::fs::write(dir.join("newfile.txt"), "a\nb\nc\n").unwrap();
        stage_file(repo, "newfile.txt").unwrap();

        let diff = read_file_diff(repo, "newfile.txt", true).unwrap();
        assert!(diff
            .header_lines
            .iter()
            .any(|line| line.starts_with("new file mode")));

        let refs: Vec<LineRef> = diff
            .hunks
            .iter()
            .flat_map(|hunk| {
                hunk.lines
                    .iter()
                    .enumerate()
                    .filter(|(_, line)| matches!(line.kind, DiffLineKind::Add))
                    .map(move |(index, _)| LineRef {
                        hunk: hunk.index,
                        line: index,
                    })
            })
            .collect();
        assert_eq!(refs.len(), 3);

        toggle_lines(repo, "newfile.txt", &refs, true).unwrap();

        // 应该回到未跟踪状态，而不是 index 里的空文件
        let staged = read_file_diff(repo, "newfile.txt", true).unwrap();
        assert!(staged.hunks.is_empty());
        let worktree = read_file_diff(repo, "newfile.txt", false).unwrap();
        assert!(worktree.untracked);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn commits_merge_with_default_message() {
        let dir = std::env::temp_dir().join(format!("firefly-mergecommit-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        init_repo(&dir);
        let repo = dir.to_str().unwrap();
        let run = |args: &[&str]| {
            std::process::Command::new("git")
                .arg("-C")
                .arg(&dir)
                .args(["-c", "user.name=T", "-c", "user.email=t@e.com"])
                .args(args)
                .status()
                .unwrap()
        };

        std::fs::write(dir.join("f.txt"), "line 1\nbase\nline 3\n").unwrap();
        run(&["add", "f.txt"]);
        run(&["commit", "-qm", "base"]);

        run(&["switch", "-qc", "feature"]);
        std::fs::write(dir.join("f.txt"), "line 1\nfeature\nline 3\n").unwrap();
        run(&["commit", "-qam", "feature"]);

        run(&["switch", "-q", "main"]);
        std::fs::write(dir.join("f.txt"), "line 1\nmain\nline 3\n").unwrap();
        run(&["commit", "-qam", "main"]);

        let merge = run(&["merge", "feature"]);
        assert!(!merge.success(), "merge 应该冲突");

        // 解决冲突并暂存
        std::fs::write(dir.join("f.txt"), "line 1\nmerged\nline 3\n").unwrap();
        run(&["add", "f.txt"]);

        // 留空信息：应使用 git 生成的合并提交信息
        let result = commit(repo, "", false).unwrap();
        assert!(
            result.subject.to_lowercase().contains("merge"),
            "subject: {}",
            result.subject
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resets_to_commit_with_each_mode() {
        let dir = std::env::temp_dir().join(format!("firefly-reset-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        init_repo(&dir);

        let repo = dir.to_str().unwrap();
        let git_commit = |message: &str| {
            let status = std::process::Command::new("git")
                .arg("-C")
                .arg(&dir)
                .args(["-c", "user.name=T", "-c", "user.email=t@e.com"])
                .args(["commit", "-qm", message])
                .status()
                .unwrap();
            assert!(status.success(), "git commit failed");
        };

        std::fs::write(dir.join("a.txt"), "one\n").unwrap();
        stage_file(repo, "a.txt").unwrap();
        git_commit("first");

        std::fs::write(dir.join("a.txt"), "two\n").unwrap();
        stage_file(repo, "a.txt").unwrap();
        git_commit("second");

        // 软重置：第二次提交的改动回到暂存区，工作区不动
        reset_to(repo, "HEAD~1", ResetMode::Soft).unwrap();
        assert!(!read_file_diff(repo, "a.txt", true).unwrap().hunks.is_empty());
        assert!(read_file_diff(repo, "a.txt", false).unwrap().hunks.is_empty());

        // 混合重置：改动从暂存区退回工作区
        reset_to(repo, "HEAD", ResetMode::Mixed).unwrap();
        assert!(read_file_diff(repo, "a.txt", true).unwrap().hunks.is_empty());
        assert!(!read_file_diff(repo, "a.txt", false).unwrap().hunks.is_empty());

        // 硬重置：工作区也恢复到该提交
        reset_to(repo, "HEAD", ResetMode::Hard).unwrap();
        assert!(read_file_diff(repo, "a.txt", false).unwrap().hunks.is_empty());
        let content = std::fs::read_to_string(dir.join("a.txt"))
            .unwrap()
            .replace("\r\n", "\n");
        assert_eq!(content, "one\n");

        let _ = std::fs::remove_dir_all(&dir);
    }
}
