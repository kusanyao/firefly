use super::{decode_bytes, run_git, run_git_output, GitError, GitResult};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BranchInfo {
    pub name: String,
    pub current: bool,
    pub upstream: Option<String>,
    /// 分支最后一次提交的时间（unix 秒）；空分支为 0
    pub last_commit: i64,
    /// 分支最后一次提交的标题；空分支为空串
    pub last_subject: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteBranch {
    /// 完整短名，例如 `origin/main`
    pub name: String,
    pub remote: String,
    pub branch: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeOutcome {
    /// 是否停在冲突状态（合并未完成，需要解决后提交或中止）。
    pub conflict: bool,
    pub message: String,
}

pub fn read_branches(repo: &str) -> GitResult<Vec<BranchInfo>> {
    // for-each-ref 不支持 %x1f 这类转义，只能靠字面分隔符；分支名里不允许出现制表符。
    let out = run_git(
        repo,
        &[
            "for-each-ref",
            "--format=%(refname:short)\t%(HEAD)\t%(upstream:short)\t%(committerdate:unix)\t%(contents:subject)",
            "refs/heads",
        ],
    )?;
    Ok(parse_branches(&out))
}

pub fn read_remote_branches(repo: &str) -> GitResult<Vec<RemoteBranch>> {
    let out = run_git(
        repo,
        &["for-each-ref", "--format=%(refname:short)", "refs/remotes"],
    )?;
    Ok(parse_remote_branches(&out))
}

fn parse_remote_branches(text: &str) -> Vec<RemoteBranch> {
    let mut list: Vec<RemoteBranch> = text
        .lines()
        .filter_map(|line| {
            let name = line.trim();
            if name.is_empty() || name.ends_with("/HEAD") {
                return None;
            }
            let (remote, branch) = name.split_once('/')?;
            Some(RemoteBranch {
                name: name.to_string(),
                remote: remote.to_string(),
                branch: branch.to_string(),
            })
        })
        .collect();
    list.sort_by(|a, b| a.name.cmp(&b.name));
    list
}

/// 把远程分支检出为同名的本地跟踪分支。
pub fn checkout_remote_branch(repo: &str, remote: &str, branch: &str) -> GitResult<()> {
    if remote.is_empty()
        || branch.is_empty()
        || remote.starts_with('-')
        || branch.starts_with('-')
    {
        return Err(GitError::new("无效的远程分支"));
    }
    let remote_ref = format!("{remote}/{branch}");
    run_git(repo, &["switch", "-c", branch, "--track", &remote_ref])?;
    Ok(())
}

/// 拉取当前分支的上游更新。冲突不算失败，返回 `conflict = true`。
pub fn pull_current(repo: &str) -> GitResult<MergeOutcome> {
    let output = run_git_output(repo, &["pull", "--no-edit"], None)?;
    let stdout = decode_bytes(&output.stdout);
    let stderr = decode_bytes(&output.stderr);

    if output.status.success() {
        return Ok(MergeOutcome {
            conflict: false,
            message: format!("{stdout}{stderr}").trim().to_string(),
        });
    }

    let combined = format!("{stdout}\n{stderr}");
    let conflict = combined.contains("CONFLICT")
        || combined.contains("Automatic merge failed")
        || combined.contains("Merge conflict");

    if conflict {
        Ok(MergeOutcome {
            conflict: true,
            message: combined.trim().to_string(),
        })
    } else {
        Err(GitError {
            message: if stderr.trim().is_empty() {
                format!("拉取失败：{}", stdout.trim())
            } else {
                format!("拉取失败：{}", stderr.trim())
            },
            stderr,
            code: output.status.code(),
        })
    }
}

/// 推送用的远程：优先 origin，否则取第一个。
fn push_remote(repo: &str) -> GitResult<String> {
    let out = run_git(repo, &["remote"])?;
    let mut first: Option<String> = None;
    for line in out.lines() {
        let name = line.trim();
        if name.is_empty() {
            continue;
        }
        if name == "origin" {
            return Ok(name.to_string());
        }
        if first.is_none() {
            first = Some(name.to_string());
        }
    }
    first.ok_or_else(|| GitError::new("仓库没有配置远程，无法推送"))
}

fn has_upstream(repo: &str) -> bool {
    run_git(
        repo,
        &[
            "rev-parse",
            "--abbrev-ref",
            "--symbolic-full-name",
            "@{upstream}",
        ],
    )
    .is_ok()
}

/// 推送当前分支。新分支还没有上游时，顺手在远程建出来并建立跟踪关系。
/// `force` 时用 `--force-with-lease`：只有远程仍是本地记住的那个版本才允许覆盖。
pub fn push_current(repo: &str, force: bool) -> GitResult<String> {
    if run_git(repo, &["symbolic-ref", "--quiet", "--short", "HEAD"]).is_err() {
        return Err(GitError::new("当前处于游离 HEAD，先切到一个分支再推送"));
    }

    let created_upstream = !has_upstream(repo);
    let mut args: Vec<String> = vec!["push".to_string()];
    if force && !created_upstream {
        // 没有上游的新分支没有「租约」可比，不需要也不能加这个参数
        args.push("--force-with-lease".to_string());
    }
    if created_upstream {
        // HEAD 在远程会被解析成同名分支
        args.push("--set-upstream".to_string());
        args.push(push_remote(repo)?);
        args.push("HEAD".to_string());
    }
    let args: Vec<&str> = args.iter().map(String::as_str).collect();

    let output = run_git_output(repo, &args, None)?;
    let stdout = decode_bytes(&output.stdout);
    let stderr = decode_bytes(&output.stderr);

    if output.status.success() {
        let message = format!("{stdout}{stderr}").trim().to_string();
        Ok(if created_upstream {
            "已创建远程分支并建立跟踪".to_string()
        } else if message.is_empty() {
            "已推送".to_string()
        } else {
            message
        })
    } else {
        Err(GitError {
            message: if stderr.trim().is_empty() {
                format!("推送失败：{}", stdout.trim())
            } else {
                format!("推送失败：{}", stderr.trim())
            },
            stderr,
            code: output.status.code(),
        })
    }
}

/// 把某个提交遴选到当前分支。冲突不算失败，返回 `conflict = true`。
pub fn cherry_pick(repo: &str, hash: &str) -> GitResult<MergeOutcome> {
    if hash.is_empty() || hash.starts_with('-') {
        return Err(GitError::new("无效的提交"));
    }

    let output = run_git_output(repo, &["cherry-pick", hash], None)?;
    let stdout = decode_bytes(&output.stdout);
    let stderr = decode_bytes(&output.stderr);

    if output.status.success() {
        return Ok(MergeOutcome {
            conflict: false,
            message: format!("{stdout}{stderr}").trim().to_string(),
        });
    }

    let combined = format!("{stdout}\n{stderr}");
    let conflict = combined.contains("CONFLICT")
        || combined.contains("could not apply")
        || combined.contains("After resolving the conflicts");

    if conflict {
        Ok(MergeOutcome {
            conflict: true,
            message: combined.trim().to_string(),
        })
    } else {
        Err(GitError {
            message: if stderr.trim().is_empty() {
                format!("遴选失败：{}", stdout.trim())
            } else {
                format!("遴选失败：{}", stderr.trim())
            },
            stderr,
            code: output.status.code(),
        })
    }
}

pub fn abort_cherry_pick(repo: &str) -> GitResult<()> {
    run_git(repo, &["cherry-pick", "--abort"])?;
    Ok(())
}

/// 抓取所有远程并清理已删除的远程跟踪分支。
pub fn fetch_remotes(repo: &str) -> GitResult<String> {
    let output = run_git_output(repo, &["fetch", "--all", "--prune"], None)?;
    let stdout = decode_bytes(&output.stdout);
    let stderr = decode_bytes(&output.stderr);

    if output.status.success() {
        let message = format!("{stdout}{stderr}").trim().to_string();
        Ok(if message.is_empty() {
            "已是最新".to_string()
        } else {
            message
        })
    } else {
        Err(GitError {
            message: if stderr.trim().is_empty() {
                "抓取远程失败".to_string()
            } else {
                format!("抓取远程失败：{}", stderr.trim())
            },
            stderr,
            code: output.status.code(),
        })
    }
}

pub fn checkout_branch(repo: &str, branch: &str) -> GitResult<()> {
    // 分支名来自 git 自己的输出，这里只做一道最低限度的防注入检查。
    if branch.is_empty() || branch.starts_with('-') {
        return Err(GitError::new("无效的分支名"));
    }
    run_git(repo, &["switch", branch])?;
    Ok(())
}

/// 把指定分支合并进当前分支。冲突不算命令失败，而是返回 `conflict = true`，
/// 让界面进入「合并中」状态而不是单纯报错。
pub fn merge_branch(repo: &str, branch: &str) -> GitResult<MergeOutcome> {
    if branch.is_empty() || branch.starts_with('-') {
        return Err(GitError::new("无效的分支名"));
    }

    let output = run_git_output(repo, &["merge", "--no-edit", branch], None)?;
    let stdout = decode_bytes(&output.stdout);
    let stderr = decode_bytes(&output.stderr);

    if output.status.success() {
        return Ok(MergeOutcome {
            conflict: false,
            message: stdout.trim().to_string(),
        });
    }

    // 冲突信息在不同 git 版本里可能落在 stdout 或 stderr，两边都要看。
    let combined = format!("{stdout}\n{stderr}");
    let conflict = combined.contains("CONFLICT")
        || combined.contains("Automatic merge failed")
        || combined.contains("Merge conflict");

    if conflict {
        Ok(MergeOutcome {
            conflict: true,
            message: combined.trim().to_string(),
        })
    } else {
        Err(GitError {
            message: if stderr.trim().is_empty() {
                "合并失败".to_string()
            } else {
                format!("合并失败：{}", stderr.trim())
            },
            stderr,
            code: output.status.code(),
        })
    }
}

pub fn abort_merge(repo: &str) -> GitResult<()> {
    run_git(repo, &["merge", "--abort"])?;
    Ok(())
}

/// 把当前分支变基到指定分支。冲突同样不算失败，返回 `conflict = true`。
pub fn rebase_branch(repo: &str, branch: &str) -> GitResult<MergeOutcome> {
    if branch.is_empty() || branch.starts_with('-') {
        return Err(GitError::new("无效的分支名"));
    }

    let output = run_git_output(repo, &["rebase", branch], None)?;
    let stdout = decode_bytes(&output.stdout);
    let stderr = decode_bytes(&output.stderr);

    if output.status.success() {
        return Ok(MergeOutcome {
            conflict: false,
            message: stdout.trim().to_string(),
        });
    }

    let combined = format!("{stdout}\n{stderr}");
    let conflict = combined.contains("CONFLICT")
        || combined.contains("could not apply")
        || combined.contains("Resolve all conflicts");

    if conflict {
        Ok(MergeOutcome {
            conflict: true,
            message: combined.trim().to_string(),
        })
    } else {
        Err(GitError {
            message: if stderr.trim().is_empty() {
                "变基失败".to_string()
            } else {
                format!("变基失败：{}", stderr.trim())
            },
            stderr,
            code: output.status.code(),
        })
    }
}

pub fn abort_rebase(repo: &str) -> GitResult<()> {
    run_git(repo, &["rebase", "--abort"])?;
    Ok(())
}

/// 删除本地分支。`force` 对应 `git branch -D`（会丢弃未合并的提交）。
pub fn delete_branch(repo: &str, branch: &str, force: bool) -> GitResult<()> {
    let branch = branch.trim();
    if branch.is_empty() || branch.starts_with('-') {
        return Err(GitError::new("无效的分支名"));
    }

    if let Ok(current) = run_git(repo, &["symbolic-ref", "--quiet", "--short", "HEAD"]) {
        if current.trim() == branch {
            return Err(GitError::new("不能删除当前分支，先切换到别的分支"));
        }
    }

    let flag = if force { "-D" } else { "-d" };
    run_git(repo, &["branch", flag, branch])?;
    Ok(())
}

/// 从当前 HEAD 创建并切换到新分支。名字合法性交给 git 校验。
pub fn create_branch(repo: &str, branch: &str) -> GitResult<()> {
    let branch = branch.trim();
    if branch.is_empty() || branch.starts_with('-') {
        return Err(GitError::new("分支名不能为空，也不能以 - 开头"));
    }
    run_git(repo, &["switch", "-c", branch])?;
    Ok(())
}

fn parse_branches(text: &str) -> Vec<BranchInfo> {
    let mut branches = Vec::new();
    for line in text.lines() {
        if line.is_empty() {
            continue;
        }
        // 用 splitn 限定字段数：提交标题本身可能含制表符，整段留给最后一个字段
        let mut fields = line.splitn(5, '\t');
        let name = fields.next().unwrap_or_default().trim();
        if name.is_empty() {
            continue;
        }
        // 非当前分支时 %(HEAD) 输出的是空格而不是空串
        let head = fields.next().unwrap_or_default().trim();
        let upstream = fields.next().unwrap_or_default().trim();
        let last_commit = fields.next().unwrap_or_default().trim().parse().unwrap_or(0);
        let last_subject = fields.next().unwrap_or_default().trim().to_string();
        branches.push(BranchInfo {
            name: name.to_string(),
            current: head == "*",
            upstream: if upstream.is_empty() {
                None
            } else {
                Some(upstream.to_string())
            },
            last_commit,
            last_subject,
        });
    }
    // 当前分支置顶，其余按最后提交时间倒序——最近动过的分支通常就是常切的
    branches.sort_by(|a, b| {
        b.current
            .cmp(&a.current)
            .then_with(|| b.last_commit.cmp(&a.last_commit))
            .then_with(|| a.name.cmp(&b.name))
    });
    branches
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_remote_branches() {
        let raw = "origin/main\norigin/feature/x\nupstream/dev\norigin/HEAD\n";
        let list = parse_remote_branches(raw);
        assert_eq!(list.len(), 3);
        // 按名字排序，且过滤掉 */HEAD
        assert_eq!(list[0].name, "origin/feature/x");
        assert_eq!(list[0].remote, "origin");
        assert_eq!(list[0].branch, "feature/x");
        assert_eq!(list[2].name, "upstream/dev");
        assert_eq!(list[2].remote, "upstream");
    }

    #[test]
    fn parses_branches_current_first() {
        let raw = "main\t*\torigin/main\t1730000000\t修复登录问题\nfeature/login\t \t\t\t\n\
alpha\t \t\t1730000500\tadd\ttabbed subject\n";
        let branches = parse_branches(raw);
        assert_eq!(branches.len(), 3);
        assert_eq!(branches[0].name, "main");
        assert!(branches[0].current);
        assert_eq!(branches[0].upstream.as_deref(), Some("origin/main"));
        assert_eq!(branches[0].last_commit, 1730000000);
        assert_eq!(branches[0].last_subject, "修复登录问题");
        // 非当前分支按最后提交时间倒序：alpha 比 feature/login 新
        assert_eq!(branches[1].name, "alpha");
        assert_eq!(branches[1].last_commit, 1730000500);
        // 标题里含制表符也要完整保留
        assert_eq!(branches[1].last_subject, "add\ttabbed subject");
        assert_eq!(branches[2].name, "feature/login");
        assert!(!branches[2].current);
        assert!(branches[2].upstream.is_none());
        assert_eq!(branches[2].last_commit, 0);
        assert_eq!(branches[2].last_subject, "");
    }

    #[test]
    fn deletes_branches_respecting_merge_state() {
        let dir = std::env::temp_dir().join(format!("firefly-branchdel-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let git = |args: &[&str]| {
            let status = std::process::Command::new("git")
                .arg("-C")
                .arg(&dir)
                .args(["-c", "user.name=T", "-c", "user.email=t@e.com"])
                .args(args)
                .status()
                .unwrap();
            assert!(status.success(), "git {args:?} failed");
        };

        let repo = dir.to_str().unwrap();
        git(&["init", "-q", "-b", "main"]);
        std::fs::write(dir.join("a.txt"), "one\n").unwrap();
        git(&["add", "a.txt"]);
        git(&["commit", "-qm", "base"]);

        // 已合并的分支：普通删除即可
        git(&["switch", "-qc", "merged"]);
        git(&["switch", "-q", "main"]);

        // 有未合并提交的分支：普通删除会被 git 拒绝
        git(&["switch", "-qc", "unmerged"]);
        std::fs::write(dir.join("b.txt"), "b\n").unwrap();
        git(&["add", "b.txt"]);
        git(&["commit", "-qm", "work"]);
        git(&["switch", "-q", "main"]);

        delete_branch(repo, "merged", false).unwrap();
        assert!(delete_branch(repo, "unmerged", false).is_err());
        delete_branch(repo, "unmerged", true).unwrap();
        assert!(delete_branch(repo, "main", false).is_err(), "当前分支不能删");

        let out = run_git(repo, &["branch", "--format=%(refname:short)"]).unwrap();
        assert_eq!(out.trim(), "main");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn pushes_new_branch_and_sets_upstream() {
        let root = std::env::temp_dir().join(format!("firefly-push-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();

        let bare = root.join("remote.git");
        let work = root.join("work");
        std::fs::create_dir_all(&work).unwrap();

        let git = |dir: &std::path::Path, args: &[&str]| {
            let status = std::process::Command::new("git")
                .arg("-C")
                .arg(dir)
                .args(["-c", "user.name=T", "-c", "user.email=t@e.com"])
                .args(args)
                .status()
                .unwrap();
            assert!(status.success(), "git {args:?} failed in {dir:?}");
        };

        let init = std::process::Command::new("git")
            .args(["init", "--bare", "-q"])
            .arg(&bare)
            .status()
            .unwrap();
        assert!(init.success());

        let repo = work.to_str().unwrap();
        git(&work, &["init", "-q", "-b", "main"]);
        git(&work, &["remote", "add", "origin", bare.to_str().unwrap()]);
        std::fs::write(work.join("a.txt"), "one\n").unwrap();
        git(&work, &["add", "a.txt"]);
        git(&work, &["commit", "-qm", "first"]);

        // 没有上游时推送：应该自动 --set-upstream 并建出远程分支
        push_current(repo, false).unwrap();
        let upstream = run_git(
            repo,
            &["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"],
        )
        .unwrap();
        assert_eq!(upstream.trim(), "origin/main");

        // 新建的分支同理
        git(&work, &["switch", "-qc", "feature"]);
        std::fs::write(work.join("b.txt"), "b\n").unwrap();
        git(&work, &["add", "b.txt"]);
        git(&work, &["commit", "-qm", "second"]);
        push_current(repo, false).unwrap();
        let upstream = run_git(
            repo,
            &["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"],
        )
        .unwrap();
        assert_eq!(upstream.trim(), "origin/feature");

        // 已经有上游时走普通 push，仍然成功
        push_current(repo, false).unwrap();

        // 改写历史后普通推送被拒绝，--force-with-lease 可以覆盖
        git(&work, &["commit", "--amend", "-qm", "second amended"]);
        assert!(push_current(repo, false).is_err(), "改写历史后普通推送应被拒");
        push_current(repo, true).unwrap();
        let remote_head = run_git(bare.to_str().unwrap(), &["rev-parse", "feature"]).unwrap();
        let local_head = run_git(repo, &["rev-parse", "HEAD"]).unwrap();
        assert_eq!(remote_head.trim(), local_head.trim());

        let _ = std::fs::remove_dir_all(&root);
    }
}
