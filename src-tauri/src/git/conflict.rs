use super::{decode_bytes, run_git, GitError, GitResult};
use serde::Serialize;
use std::path::Path;

/// 冲突文件太大就不解析了，交给外部编辑器处理。
const MAX_CONFLICT_BYTES: usize = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictBlock {
    pub index: usize,
    /// 冲突标记后面跟的内容（通常是分支名或 HEAD）
    pub ours_label: String,
    pub theirs_label: String,
    pub ours: Vec<String>,
    pub theirs: Vec<String>,
    /// diff3 风格才有的公共祖先行
    pub base: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictSegment {
    /// "context" | "block"
    pub kind: &'static str,
    pub lines: Vec<String>,
    pub block: Option<ConflictBlock>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictFile {
    pub path: String,
    pub binary: bool,
    /// 修改/删除类冲突：工作区里没有这个文件
    pub missing: bool,
    pub too_large: bool,
    pub segments: Vec<ConflictSegment>,
    /// 还没解决的冲突块数量（文件里残留的 `<<<<<<<` 数）
    pub unresolved: usize,
}

enum RawSegment {
    Context(Vec<Vec<u8>>),
    Block(RawBlock),
}

struct RawBlock {
    ours_label: String,
    theirs_label: String,
    ours: Vec<Vec<u8>>,
    theirs: Vec<Vec<u8>>,
    base: Vec<Vec<u8>>,
    /// 原样的整块（含冲突标记），没选中这块的解决方式时原样写回
    whole: Vec<Vec<u8>>,
}

fn split_lines(bytes: &[u8]) -> Vec<Vec<u8>> {
    bytes
        .split_inclusive(|b| *b == b'\n')
        .map(|line| line.to_vec())
        .collect()
}

/// 把文件按 `<<<<<<<` / `=======` / `>>>>>>>` 切成「普通行 + 冲突块」。
fn parse_segments(lines: &[Vec<u8>]) -> Vec<RawSegment> {
    let mut segments = Vec::new();
    let mut context: Vec<Vec<u8>> = Vec::new();
    let mut index = 0;

    while index < lines.len() {
        let line = &lines[index];
        if !line.starts_with(b"<<<<<<<") {
            context.push(line.clone());
            index += 1;
            continue;
        }

        let ours_label = decode_bytes(&line[7..]).trim().to_string();
        let mut whole = vec![line.clone()];
        let mut ours = Vec::new();
        let mut base = Vec::new();
        let mut theirs = Vec::new();
        let mut theirs_label = String::new();

        // 0 = ours，1 = base（diff3），2 = theirs
        let mut mode = 0;
        index += 1;
        while index < lines.len() {
            let current = &lines[index];
            whole.push(current.clone());

            if mode == 0 && current.starts_with(b"|||||||") {
                mode = 1;
            } else if mode != 2 && current.starts_with(b"=======") {
                mode = 2;
            } else if current.starts_with(b">>>>>>>") {
                theirs_label = decode_bytes(&current[7..]).trim().to_string();
                index += 1;
                break;
            } else if mode == 0 {
                ours.push(current.clone());
            } else if mode == 1 {
                base.push(current.clone());
            } else {
                theirs.push(current.clone());
            }
            index += 1;
        }

        if !context.is_empty() {
            segments.push(RawSegment::Context(std::mem::take(&mut context)));
        }
        segments.push(RawSegment::Block(RawBlock {
            ours_label,
            theirs_label,
            ours,
            theirs,
            base,
            whole,
        }));
    }

    if !context.is_empty() {
        segments.push(RawSegment::Context(context));
    }
    segments
}

fn count_markers(bytes: &[u8]) -> usize {
    bytes
        .split_inclusive(|b| *b == b'\n')
        .filter(|line| line.starts_with(b"<<<<<<<"))
        .count()
}

fn read_or_missing(path: &Path) -> Option<Vec<u8>> {
    std::fs::read(path).ok()
}

pub fn read_conflict(repo: &str, path: &str) -> GitResult<ConflictFile> {
    let abs = Path::new(repo).join(path);
    let mut result = ConflictFile {
        path: path.to_string(),
        binary: false,
        missing: false,
        too_large: false,
        segments: Vec::new(),
        unresolved: 0,
    };

    let Some(bytes) = read_or_missing(&abs) else {
        // 修改/删除冲突：工作区没有这个文件
        result.missing = true;
        return Ok(result);
    };

    if bytes.len() > MAX_CONFLICT_BYTES {
        result.too_large = true;
        return Ok(result);
    }
    if bytes.iter().take(8000).any(|b| *b == 0) {
        result.binary = true;
        return Ok(result);
    }

    let lines = split_lines(&bytes);
    let mut block_index = 0;
    for segment in parse_segments(&lines) {
        match segment {
            RawSegment::Context(raw) => {
                let text = raw.iter().map(|line| line_text(line)).collect();
                result.segments.push(ConflictSegment {
                    kind: "context",
                    lines: text,
                    block: None,
                });
            }
            RawSegment::Block(block) => {
                result.segments.push(ConflictSegment {
                    kind: "block",
                    lines: Vec::new(),
                    block: Some(ConflictBlock {
                        index: block_index,
                        ours_label: block.ours_label,
                        theirs_label: block.theirs_label,
                        ours: block.ours.iter().map(|line| line_text(line)).collect(),
                        theirs: block.theirs.iter().map(|line| line_text(line)).collect(),
                        base: block.base.iter().map(|line| line_text(line)).collect(),
                    }),
                });
                block_index += 1;
            }
        }
    }
    result.unresolved = block_index;
    Ok(result)
}

fn line_text(raw: &[u8]) -> String {
    decode_bytes(raw).trim_end_matches(['\r', '\n']).to_string()
}

/// 解决第 `block` 个冲突块：ours / theirs / both。全部解决后自动 `git add` 标记为已解决。
pub fn resolve_conflict_block(
    repo: &str,
    path: &str,
    block: usize,
    side: &str,
) -> GitResult<ConflictFile> {
    let abs = Path::new(repo).join(path);
    let bytes = std::fs::read(&abs)
        .map_err(|e| GitError::new(format!("读取文件失败（{path}）：{e}")))?;
    let lines = split_lines(&bytes);

    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut current = 0;
    let mut found = false;

    for segment in parse_segments(&lines) {
        match segment {
            RawSegment::Context(raw) => {
                for line in &raw {
                    out.extend_from_slice(line);
                }
            }
            RawSegment::Block(raw) => {
                if current == block {
                    found = true;
                    match side {
                        "ours" => raw.ours.iter().for_each(|line| out.extend_from_slice(line)),
                        "theirs" => raw.theirs.iter().for_each(|line| out.extend_from_slice(line)),
                        "both" => {
                            raw.ours.iter().for_each(|line| out.extend_from_slice(line));
                            raw.theirs.iter().for_each(|line| out.extend_from_slice(line));
                        }
                        _ => return Err(GitError::new("未知的解决方式")),
                    }
                } else {
                    for line in &raw.whole {
                        out.extend_from_slice(line);
                    }
                }
                current += 1;
            }
        }
    }

    if !found {
        return Err(GitError::new("该冲突块已不存在，请刷新后重试"));
    }

    std::fs::write(&abs, &out).map_err(|e| GitError::new(format!("写入文件失败（{path}）：{e}")))?;
    if count_markers(&out) == 0 {
        run_git(repo, &["add", "--", path])?;
    }

    read_conflict(repo, path)
}

/// 整文件采用某一侧（`git checkout --ours/--theirs`），随后标记为已解决。
pub fn take_conflict_side(repo: &str, path: &str, side: &str) -> GitResult<ConflictFile> {
    let flag = match side {
        "ours" => "--ours",
        "theirs" => "--theirs",
        _ => return Err(GitError::new("未知的解决方式")),
    };
    run_git(repo, &["checkout", flag, "--", path])?;
    run_git(repo, &["add", "--", path])?;
    read_conflict(repo, path)
}

/// 文件已在外部编辑好（没有冲突标记），直接标记为已解决。
pub fn mark_resolved(repo: &str, path: &str) -> GitResult<ConflictFile> {
    run_git(repo, &["add", "--", path])?;
    read_conflict(repo, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    const CONFLICT: &[u8] = b"line 1\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> feature\nline 3\n";

    #[test]
    fn parses_single_conflict_block() {
        let lines = split_lines(CONFLICT);
        let segments = parse_segments(&lines);
        assert_eq!(segments.len(), 3);

        match &segments[1] {
            RawSegment::Block(block) => {
                assert_eq!(block.ours_label, "HEAD");
                assert_eq!(block.theirs_label, "feature");
                assert_eq!(block.ours, vec![b"ours\n".to_vec()]);
                assert_eq!(block.theirs, vec![b"theirs\n".to_vec()]);
                assert!(block.base.is_empty());
            }
            _ => panic!("middle segment should be a block"),
        }
    }

    #[test]
    fn parses_diff3_base_section() {
        let raw = b"<<<<<<< HEAD\na\n||||||| merged common ancestors\nb\n=======\nc\n>>>>>>> other\n";
        let segments = parse_segments(&split_lines(raw));
        match &segments[0] {
            RawSegment::Block(block) => {
                assert_eq!(block.ours, vec![b"a\n".to_vec()]);
                assert_eq!(block.base, vec![b"b\n".to_vec()]);
                assert_eq!(block.theirs, vec![b"c\n".to_vec()]);
            }
            _ => panic!("expected block"),
        }
    }

    #[test]
    fn counts_remaining_markers() {
        assert_eq!(count_markers(CONFLICT), 1);
        assert_eq!(count_markers(b"no conflicts here\n"), 0);
    }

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
    fn resolves_real_merge_conflict_block() {
        let dir = std::env::temp_dir().join(format!("firefly-conflict-{}", std::process::id()));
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

        // 合并产生冲突
        let merge = run(&["merge", "feature"]);
        assert!(!merge.success(), "merge 应该冲突");

        let conflict = read_conflict(repo, "f.txt").unwrap();
        assert_eq!(conflict.unresolved, 1);
        assert!(!conflict.binary);

        // 采用我方（main）
        let after = resolve_conflict_block(repo, "f.txt", 0, "ours").unwrap();
        assert_eq!(after.unresolved, 0);

        let content = std::fs::read_to_string(dir.join("f.txt"))
            .unwrap()
            .replace("\r\n", "\n");
        assert_eq!(content, "line 1\nmain\nline 3\n");

        // 全部解决后应已 auto `git add`：index 里不再有未合并条目
        let unmerged = run_git(repo, &["ls-files", "-u", "--", "f.txt"]).unwrap();
        assert!(unmerged.trim().is_empty(), "still unmerged: {unmerged:?}");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn marks_missing_file_as_such() {
        let dir = std::env::temp_dir().join(format!("firefly-conflict-missing-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let repo = dir.to_str().unwrap();
        let conflict = read_conflict(repo, "nope.txt").unwrap();
        assert!(conflict.missing);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
