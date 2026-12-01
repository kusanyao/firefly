use super::{decode_bytes, run_git, run_git_bytes, GitResult};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitSummary {
    pub hash: String,
    pub short_hash: String,
    pub author: String,
    pub timestamp: i64,
    pub subject: String,
    /// 提交信息正文（标题之后的部分，可能为空）
    pub body: String,
    pub refs: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitFile {
    pub path: String,
    pub orig_path: Option<String>,
    /// 单字母状态：A/M/D/R/C/T
    pub status: String,
}

pub fn read_log(repo: &str, limit: usize) -> GitResult<Vec<CommitSummary>> {
    let limit = limit.clamp(1, 1000);
    let limit_arg = format!("-n{limit}");
    let bytes = run_git_bytes(
        repo,
        &[
            "log",
            limit_arg.as_str(),
            "--date-order",
            // 用全名（refs/heads/…、refs/remotes/…）才能准确区分本地/远程/tag。
            "--decorate=full",
            "--format=%H%x1f%h%x1f%an%x1f%at%x1f%s%x1f%D%x1f%b%x1e",
        ],
        None,
    )?;
    Ok(parse_log(&decode_bytes(&bytes)))
}

pub fn read_commit_files(repo: &str, hash: &str) -> GitResult<Vec<CommitFile>> {
    // 合并提交默认不输出文件列表，-m 取与第一个父提交的差异。
    let bytes = run_git_bytes(
        repo,
        &[
            "show",
            "--first-parent",
            "-m",
            "--format=",
            "--name-status",
            "-z",
            hash,
        ],
        None,
    )?;
    Ok(parse_name_status(&bytes))
}

fn parse_log(text: &str) -> Vec<CommitSummary> {
    text.split('\x1e')
        .filter_map(|record| {
            // 每条记录后面 git 会补一个换行
            let record = record.trim_start_matches(['\r', '\n']);
            if record.is_empty() {
                return None;
            }
            parse_commit_fields(record)
        })
        .collect()
}

/// 所有分支的最近提交，用于遴选选择器。
pub fn read_all_commits(repo: &str, limit: usize) -> GitResult<Vec<CommitSummary>> {
    let limit = limit.clamp(1, 500);
    let limit_arg = format!("-n{limit}");
    let out = run_git(
        repo,
        &[
            "log",
            limit_arg.as_str(),
            "--all",
            "--date-order",
            "--decorate=full",
            "--format=%H%x1f%h%x1f%an%x1f%at%x1f%s%x1f%D%x1f%b%x1e",
        ],
    )?;
    Ok(parse_log(&out))
}

fn parse_commit_fields(rest: &str) -> Option<CommitSummary> {
    let mut fields = rest.split('\x1f');
    let hash = fields.next().unwrap_or_default();
    if hash.is_empty() {
        return None;
    }
    Some(CommitSummary {
        hash: hash.to_string(),
        short_hash: fields.next().unwrap_or_default().to_string(),
        author: fields.next().unwrap_or_default().to_string(),
        timestamp: fields.next().and_then(|v| v.parse().ok()).unwrap_or(0),
        subject: fields.next().unwrap_or_default().to_string(),
        refs: fields.next().unwrap_or_default().to_string(),
        // 正文是最后一个字段，里面可能有多行；去掉末尾换行即可
        body: fields
            .next()
            .unwrap_or_default()
            .trim_end_matches(['\r', '\n'])
            .to_string(),
    })
}

fn parse_name_status(bytes: &[u8]) -> Vec<CommitFile> {
    let mut files = Vec::new();
    let mut tokens = bytes.split(|b| *b == 0);

    while let Some(status) = tokens.next() {
        if status.is_empty() {
            continue;
        }
        let status = decode_bytes(status);
        let kind = status.chars().next().unwrap_or('M');

        // 重命名/复制记录：<status>\0<old>\0<new>\0
        if kind == 'R' || kind == 'C' {
            let old = tokens.next().map(decode_bytes);
            let new = tokens.next().map(decode_bytes);
            if let (Some(old), Some(new)) = (old, new) {
                files.push(CommitFile {
                    path: new,
                    orig_path: Some(old),
                    status: kind.to_string(),
                });
            }
            continue;
        }

        if let Some(path) = tokens.next() {
            files.push(CommitFile {
                path: decode_bytes(path),
                orig_path: None,
                status: kind.to_string(),
            });
        }
    }

    files
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_log_records() {
        let raw = "abc123\x1fabc\x1f张三\x1f1730000000\x1f修复登录问题\x1fHEAD -> main\x1f正文第一行\n正文第二行\n\x1e\n\
def456\x1fdef\x1f李四\x1f1729000000\x1f初始化\x1f\x1f\x1e\n";
        let commits = parse_log(raw);
        assert_eq!(commits.len(), 2);
        assert_eq!(commits[0].hash, "abc123");
        assert_eq!(commits[0].author, "张三");
        assert_eq!(commits[0].timestamp, 1730000000);
        assert_eq!(commits[0].subject, "修复登录问题");
        assert_eq!(commits[0].refs, "HEAD -> main");
        assert_eq!(commits[0].body, "正文第一行\n正文第二行");
        assert!(commits[1].refs.is_empty());
        assert!(commits[1].body.is_empty());
    }

    #[test]
    fn parses_name_status_with_rename() {
        let raw = b"M\0src/main.rs\0A\0new.txt\0R100\0old.txt\0new.txt\0";
        let files = parse_name_status(raw);
        assert_eq!(files.len(), 3);
        assert_eq!(files[0].path, "src/main.rs");
        assert_eq!(files[0].status, "M");
        assert_eq!(files[1].status, "A");
        assert_eq!(files[2].status, "R");
        assert_eq!(files[2].orig_path.as_deref(), Some("old.txt"));
        assert_eq!(files[2].path, "new.txt");
    }
}
