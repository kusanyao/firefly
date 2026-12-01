export interface StatusEntry {
  path: string;
  origPath: string | null;
  indexStatus: string;
  worktreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
  conflicted: boolean;
}

export interface RepoStatus {
  /** 当前 HEAD 指向的提交；初始仓库没有提交时为 null */
  head: string | null;
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  detached: boolean;
  initial: boolean;
  merging: boolean;
  rebasing: boolean;
  cherryPicking: boolean;
  entries: StatusEntry[];
}

export type DiffLineKind = "context" | "add" | "del" | "nonewline";

export interface DiffLine {
  kind: DiffLineKind;
  oldNo: number | null;
  newNo: number | null;
  text: string;
}

export interface LineRef {
  hunk: number;
  line: number;
}

export interface Hunk {
  index: number;
  header: string;
  section: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface FileDiff {
  path: string;
  staged: boolean;
  binary: boolean;
  untracked: boolean;
  tooLarge: boolean;
  headerLines: string[];
  hunks: Hunk[];
  additions: number;
  deletions: number;
}

export interface RepoInfo {
  root: string;
  status: RepoStatus;
}

export interface CommitResult {
  hash: string;
  subject: string;
}

export type ResetMode = "soft" | "mixed" | "hard";

export type ConflictSide = "ours" | "theirs" | "both";

export interface ConflictBlock {
  index: number;
  oursLabel: string;
  theirsLabel: string;
  ours: string[];
  theirs: string[];
  base: string[];
}

export interface ConflictSegment {
  kind: "context" | "block";
  lines: string[];
  block: ConflictBlock | null;
}

export interface ConflictFile {
  path: string;
  binary: boolean;
  /** 修改/删除冲突：工作区里没有这个文件 */
  missing: boolean;
  tooLarge: boolean;
  segments: ConflictSegment[];
  /** 还没解决的冲突块数量 */
  unresolved: number;
}

export interface BranchInfo {
  name: string;
  current: boolean;
  upstream: string | null;
  /** 分支最后一次提交的时间（unix 秒），空分支为 0 */
  lastCommit: number;
  /** 分支最后一次提交的标题，空分支为空串 */
  lastSubject: string;
}

export interface RemoteBranch {
  name: string;
  remote: string;
  branch: string;
}

export interface CommitSummary {
  hash: string;
  shortHash: string;
  author: string;
  timestamp: number;
  subject: string;
  /** 提交信息正文（标题之后的部分） */
  body: string;
  refs: string;
}

export interface MergeOutcome {
  conflict: boolean;
  message: string;
}

export interface CommitFile {
  path: string;
  origPath: string | null;
  status: string;
}

export interface AppInit {
  recent: string[];
  lastRepo: string | null;
  version: string;
}

export interface AppError {
  kind: string;
  message: string;
  detail?: string;
}
