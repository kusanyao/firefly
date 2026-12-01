import { invoke } from "@tauri-apps/api/core";
import { t } from "./i18n";
import type {
  AppError,
  AppInit,
  BranchInfo,
  CommitFile,
  CommitResult,
  CommitSummary,
  ConflictFile,
  ConflictSide,
  FileDiff,
  LineRef,
  MergeOutcome,
  RemoteBranch,
  RepoInfo,
  RepoStatus,
  ResetMode,
} from "../types";

function toAppError(error: unknown): AppError {
  if (typeof error === "string") {
    return { kind: "unknown", message: error };
  }
  if (error && typeof error === "object") {
    const candidate = error as Partial<AppError>;
    if (typeof candidate.message === "string") {
      return {
        kind: candidate.kind ?? "unknown",
        message: candidate.message,
        detail: candidate.detail,
      };
    }
  }
  return { kind: "unknown", message: t("error.unknown") };
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw toAppError(error);
  }
}

export const ipc = {
  init: () => call<AppInit>("app_init"),

  repoOpen: (path: string) => call<RepoInfo>("repo_open", { path }),
  repoStatus: (repo: string) => call<RepoStatus>("repo_status", { repo }),
  repoDiff: (repo: string, path: string, staged: boolean) =>
    call<FileDiff>("repo_diff", { repo, path, staged }),

  stageFile: (repo: string, path: string) => call<void>("stage_file", { repo, path }),
  unstageFile: (repo: string, path: string) => call<void>("unstage_file", { repo, path }),
  discardFile: (repo: string, path: string) => call<void>("discard_file", { repo, path }),
  stageAll: (repo: string) => call<void>("stage_all", { repo }),
  unstageAll: (repo: string) => call<void>("unstage_all", { repo }),
  toggleHunk: (
    repo: string,
    path: string,
    hunkIndex: number,
    expectedHeader: string,
    staged: boolean,
  ) => call<void>("toggle_hunk", { repo, path, hunkIndex, expectedHeader, staged }),
  toggleLines: (repo: string, path: string, lines: LineRef[], staged: boolean) =>
    call<void>("toggle_lines", { repo, path, lines, staged }),

  terminalOpen: (repo: string, rows: number, cols: number) =>
    call<void>("terminal_open", { repo, rows, cols }),
  terminalWrite: (data: string) => call<void>("terminal_write", { data }),
  terminalResize: (rows: number, cols: number) =>
    call<void>("terminal_resize", { rows, cols }),
  terminalClose: () => call<void>("terminal_close"),

  repoConflict: (repo: string, path: string) =>
    call<ConflictFile>("repo_conflict", { repo, path }),
  resolveConflictBlock: (repo: string, path: string, block: number, side: ConflictSide) =>
    call<ConflictFile>("resolve_conflict_block", { repo, path, block, side }),
  takeConflictSide: (repo: string, path: string, side: ConflictSide) =>
    call<ConflictFile>("take_conflict_side", { repo, path, side }),
  markConflictResolved: (repo: string, path: string) =>
    call<ConflictFile>("mark_conflict_resolved", { repo, path }),

  commit: (repo: string, message: string, amend: boolean) =>
    call<CommitResult>("commit", { repo, message, amend }),
  resetTo: (repo: string, hash: string, mode: ResetMode) =>
    call<void>("reset_to", { repo, hash, mode }),

  repoBranches: (repo: string) => call<BranchInfo[]>("repo_branches", { repo }),
  repoRemoteBranches: (repo: string) =>
    call<RemoteBranch[]>("repo_remote_branches", { repo }),
  fetchRemotes: (repo: string) => call<string>("fetch_remotes", { repo }),
  pullCurrent: (repo: string) => call<MergeOutcome>("pull_current", { repo }),
  pushCurrent: (repo: string, force = false) =>
    call<string>("push_current", { repo, force }),
  checkoutRemoteBranch: (repo: string, remote: string, branch: string) =>
    call<void>("checkout_remote_branch", { repo, remote, branch }),
  checkoutBranch: (repo: string, branch: string) =>
    call<void>("checkout_branch", { repo, branch }),
  createBranch: (repo: string, branch: string) =>
    call<void>("create_branch", { repo, branch }),
  deleteBranch: (repo: string, branch: string, force: boolean) =>
    call<void>("delete_branch", { repo, branch, force }),
  mergeBranch: (repo: string, branch: string) =>
    call<MergeOutcome>("merge_branch", { repo, branch }),
  abortMerge: (repo: string) => call<void>("abort_merge", { repo }),
  rebaseBranch: (repo: string, branch: string) =>
    call<MergeOutcome>("rebase_branch", { repo, branch }),
  abortRebase: (repo: string) => call<void>("abort_rebase", { repo }),
  cherryPick: (repo: string, hash: string) =>
    call<MergeOutcome>("cherry_pick", { repo, hash }),
  abortCherryPick: (repo: string) => call<void>("abort_cherry_pick", { repo }),

  repoLog: (repo: string, limit = 100) => call<CommitSummary[]>("repo_log", { repo, limit }),
  allCommits: (repo: string, limit = 100) =>
    call<CommitSummary[]>("all_commits", { repo, limit }),
  commitFiles: (repo: string, hash: string) => call<CommitFile[]>("commit_files", { repo, hash }),
  commitDiff: (repo: string, hash: string, path: string) =>
    call<FileDiff>("commit_diff", { repo, hash, path }),
};
