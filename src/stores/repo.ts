import { create } from "zustand";
import { t } from "../lib/i18n";
import { ipc } from "../lib/ipc";
import type {
  AppError,
  BranchInfo,
  CommitFile,
  CommitSummary,
  ConflictFile,
  ConflictSide,
  FileDiff,
  LineRef,
  RemoteBranch,
  RepoStatus,
  ResetMode,
} from "../types";

export type ViewMode = "changes" | "history";

export interface Selection {
  path: string;
  staged: boolean;
}

interface RepoStore {
  ready: boolean;
  /** 应用版本号，来自 Rust 端的 CARGO_PKG_VERSION */
  version: string;
  recent: string[];
  lastRepo: string | null;
  repo: string | null;
  status: RepoStatus | null;
  selection: Selection | null;
  diff: FileDiff | null;
  diffLoading: boolean;
  conflict: ConflictFile | null;
  conflictLoading: boolean;
  busy: boolean;
  error: AppError | null;
  notice: string | null;

  branches: BranchInfo[];
  remotes: RemoteBranch[];
  branchesLoading: boolean;
  fetching: boolean;
  syncing: boolean;
  /** 普通推送被拒（non-fast-forward）后，等待用户确认是否强制推送 */
  forcePushPending: boolean;
  /** 底部内嵌终端面板是否展开 */
  terminalOpen: boolean;

  view: ViewMode;
  commits: CommitSummary[];
  historyLoading: boolean;
  selectedCommit: CommitSummary | null;
  commitFiles: CommitFile[];
  commitFilesLoading: boolean;
  selectedCommitFile: string | null;
  commitDiff: FileDiff | null;
  commitDiffLoading: boolean;

  init: () => Promise<void>;
  openRepo: (path: string, silent?: boolean) => Promise<void>;
  refresh: () => Promise<void>;
  select: (path: string, staged: boolean) => Promise<void>;
  stageFile: (path: string) => Promise<void>;
  unstageFile: (path: string) => Promise<void>;
  discardFile: (path: string) => Promise<void>;
  stageAll: () => Promise<void>;
  unstageAll: () => Promise<void>;
  toggleHunk: (hunkIndex: number, header: string, staged: boolean) => Promise<void>;
  toggleLines: (lines: LineRef[], staged: boolean) => Promise<void>;
  resolveConflictBlock: (block: number, side: ConflictSide) => Promise<void>;
  takeConflictSide: (side: ConflictSide) => Promise<void>;
  markResolved: () => Promise<void>;
  commit: (message: string, amend: boolean) => Promise<boolean>;
  loadBranches: () => Promise<void>;
  fetchRemotes: () => Promise<void>;
  pullChanges: () => Promise<void>;
  pushChanges: (force?: boolean) => Promise<void>;
  requestForcePush: () => void;
  dismissForcePush: () => void;
  toggleTerminal: () => void;
  closeTerminal: () => void;
  /** 组件里发一条 toast 提示 */
  notify: (text: string) => void;
  checkoutRemote: (remote: string, branch: string) => Promise<void>;
  switchBranch: (branch: string) => Promise<void>;
  createBranch: (branch: string) => Promise<boolean>;
  deleteBranch: (branch: string, force: boolean) => Promise<boolean>;
  mergeBranch: (branch: string) => Promise<boolean>;
  abortMerge: () => Promise<void>;
  rebaseBranch: (branch: string) => Promise<boolean>;
  abortRebase: () => Promise<void>;
  cherryPick: (hash: string) => Promise<boolean>;
  abortCherryPick: () => Promise<void>;
  resetTo: (hash: string, mode: ResetMode) => Promise<boolean>;
  setView: (view: ViewMode) => void;
  loadHistory: () => Promise<void>;
  selectCommit: (commit: CommitSummary) => Promise<void>;
  selectCommitFile: (path: string) => Promise<void>;
  dismissError: () => void;
  dismissNotice: () => void;
}

/** 远程分支上有本地没有的提交时，git 会用这些措辞拒绝普通推送。 */
function isNonFastForward(error: AppError): boolean {
  const text = `${error.message}\n${error.detail ?? ""}`;
  return /non-fast-forward|\[rejected\]|Updates were rejected|fetch first/i.test(text);
}

let selectionSeq = 0;
let noticeTimer: ReturnType<typeof setTimeout> | null = null;

export const useRepo = create<RepoStore>((set, get) => {
  const showNotice = (text: string) => {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ notice: text });
    noticeTimer = setTimeout(() => set({ notice: null }), 3200);
  };

  const resetHistory = {
    commits: [] as CommitSummary[],
    selectedCommit: null,
    commitFiles: [] as CommitFile[],
    selectedCommitFile: null,
    commitDiff: null,
  };

  return {
    ready: false,
    version: "",
    recent: [],
    lastRepo: null,
    repo: null,
    status: null,
    selection: null,
    diff: null,
    diffLoading: false,
    conflict: null,
    conflictLoading: false,
    busy: false,
    error: null,
    notice: null,

    branches: [],
    remotes: [],
    branchesLoading: false,
    fetching: false,
    syncing: false,
    forcePushPending: false,
    terminalOpen: false,

    view: "changes",
    commits: [],
    historyLoading: false,
    selectedCommit: null,
    commitFiles: [],
    commitFilesLoading: false,
    selectedCommitFile: null,
    commitDiff: null,
    commitDiffLoading: false,

    init: async () => {
      try {
        const data = await ipc.init();
        set({ ready: true, recent: data.recent, lastRepo: data.lastRepo, version: data.version });
        if (data.lastRepo) {
          await get().openRepo(data.lastRepo, true);
        }
      } catch (error) {
        set({ ready: true, error: error as AppError });
      }
    },

    openRepo: async (path, silent = false) => {
      try {
        set({ busy: true, error: null });
        const info = await ipc.repoOpen(path);
        const data = await ipc.init();
        set({
          busy: false,
          repo: info.root,
          status: info.status,
          recent: data.recent,
          lastRepo: info.root,
          selection: null,
          diff: null,
          conflict: null,
          branches: [],
          remotes: [],
          // 终端的工作目录属于旧仓库，切仓库时收起来（后端也会杀掉会话）
          terminalOpen: false,
          ...resetHistory,
        });

        void get().loadBranches();

        if (get().view === "history") {
          await get().loadHistory();
          return;
        }

        // 打开仓库后自动选中第一个改动文件，和 SmartGit 的习惯一致。
        const first =
          info.status.entries.find((entry) => entry.unstaged || entry.untracked) ??
          info.status.entries.find((entry) => entry.staged);
        if (first) {
          await get().select(first.path, !first.unstaged && first.staged);
        }
      } catch (error) {
        set({ busy: false });
        if (!silent) set({ error: error as AppError });
      }
    },

    refresh: async () => {
      const { repo, selection } = get();
      if (!repo) return;
      try {
        const status = await ipc.repoStatus(repo);
        set({ status });
        if (!selection) return;

        const entry = status.entries.find((item) => item.path === selection.path);
        const stillVisible =
          entry && (selection.staged ? entry.staged : entry.unstaged || entry.untracked);
        if (!stillVisible) {
          set({ selection: null, diff: null, conflict: null });
          return;
        }

        if (entry?.conflicted) {
          const seq = ++selectionSeq;
          const conflict = await ipc.repoConflict(repo, selection.path);
          if (seq === selectionSeq) set({ conflict, conflictLoading: false });
          return;
        }

        // 静默重载 diff：不清空旧内容，避免文件监视器触发时滚动位置跳回顶部。
        const seq = ++selectionSeq;
        const diff = await ipc.repoDiff(repo, selection.path, selection.staged);
        if (seq === selectionSeq) {
          // diffLoading: false 同时兜住「刷新抢在 select 之前完成」的情况
          set({ diff, diffLoading: false });
        }
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    select: async (path, staged) => {
      const { repo } = get();
      if (!repo) return;
      const seq = ++selectionSeq;
      set({ selection: { path, staged }, diff: null, diffLoading: true, conflict: null });
      const entry = get().status?.entries.find((item) => item.path === path);
      if (entry?.conflicted) {
        set({ diffLoading: false, conflictLoading: true });
        try {
          const conflict = await ipc.repoConflict(repo, path);
          if (seq !== selectionSeq) return;
          set({ conflict, conflictLoading: false });
        } catch (error) {
          if (seq !== selectionSeq) return;
          set({ conflictLoading: false, error: error as AppError });
        }
        return;
      }
      try {
        const diff = await ipc.repoDiff(repo, path, staged);
        if (seq !== selectionSeq) return;
        set({ diff, diffLoading: false });
      } catch (error) {
        if (seq !== selectionSeq) return;
        set({ diff: null, diffLoading: false, error: error as AppError });
      }
    },

    stageFile: async (path) => {
      const repo = get().repo;
      if (!repo) return;
      try {
        await ipc.stageFile(repo, path);
        await get().refresh();
        const entry = get().status?.entries.find((item) => item.path === path);
        if (entry?.staged) await get().select(path, true);
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    unstageFile: async (path) => {
      const repo = get().repo;
      if (!repo) return;
      try {
        await ipc.unstageFile(repo, path);
        await get().refresh();
        const entry = get().status?.entries.find((item) => item.path === path);
        if (entry) await get().select(path, false);
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    discardFile: async (path) => {
      const repo = get().repo;
      if (!repo) return;
      try {
        await ipc.discardFile(repo, path);
        if (get().selection?.path === path) {
          set({ selection: null, diff: null });
        }
        await get().refresh();
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    stageAll: async () => {
      const repo = get().repo;
      if (!repo) return;
      const selection = get().selection;
      try {
        await ipc.stageAll(repo);
        await get().refresh();
        if (selection) await get().select(selection.path, true);
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    unstageAll: async () => {
      const repo = get().repo;
      if (!repo) return;
      const selection = get().selection;
      try {
        await ipc.unstageAll(repo);
        await get().refresh();
        if (selection) await get().select(selection.path, false);
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    toggleHunk: async (hunkIndex, header, staged) => {
      const { repo, selection } = get();
      if (!repo || !selection) return;
      try {
        await ipc.toggleHunk(repo, selection.path, hunkIndex, header, staged);
        await get().refresh();
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    toggleLines: async (lines, staged) => {
      const { repo, selection } = get();
      if (!repo || !selection || lines.length === 0) return;
      try {
        await ipc.toggleLines(repo, selection.path, lines, staged);
        await get().refresh();
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    resolveConflictBlock: async (block, side) => {
      const { repo, selection } = get();
      if (!repo || !selection) return;
      try {
        set({ error: null });
        const conflict = await ipc.resolveConflictBlock(repo, selection.path, block, side);
        set({ conflict, conflictLoading: false });
        if (conflict.unresolved === 0) {
          showNotice(t("notice.conflictResolved"));
        }
        await get().refresh();
        // 解决完的文件从「未暂存」挪到「已暂存」，选区被清掉时跟过去，免得面板变空
        if (!get().selection) await get().select(selection.path, true);
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    takeConflictSide: async (side) => {
      const { repo, selection } = get();
      if (!repo || !selection) return;
      try {
        set({ error: null });
        await ipc.takeConflictSide(repo, selection.path, side);
        showNotice(side === "ours" ? t("notice.tookOurs") : t("notice.tookTheirs"));
        await get().refresh();
        if (!get().selection) await get().select(selection.path, true);
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    markResolved: async () => {
      const { repo, selection } = get();
      if (!repo || !selection) return;
      try {
        set({ error: null });
        await ipc.markConflictResolved(repo, selection.path);
        showNotice(t("notice.markedResolved"));
        await get().refresh();
        if (!get().selection) await get().select(selection.path, true);
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    commit: async (message, amend) => {
      const repo = get().repo;
      if (!repo) return false;
      try {
        set({ busy: true, error: null });
        const result = await ipc.commit(repo, message, amend);
        set({ busy: false, selection: null, diff: null });
        showNotice(t("notice.committed", { hash: result.hash, subject: result.subject }));
        await get().refresh();
        if (get().commits.length > 0) await get().loadHistory();
        return true;
      } catch (error) {
        set({ busy: false, error: error as AppError });
        return false;
      }
    },

    loadBranches: async () => {
      const { repo } = get();
      if (!repo) return;
      try {
        set({ branchesLoading: true });
        const [branches, remotes] = await Promise.all([
          ipc.repoBranches(repo),
          ipc.repoRemoteBranches(repo),
        ]);
        set({ branches, remotes, branchesLoading: false });
      } catch (error) {
        set({ branchesLoading: false, error: error as AppError });
      }
    },

    fetchRemotes: async () => {
      const { repo } = get();
      if (!repo) return;
      try {
        set({ fetching: true, error: null });
        await ipc.fetchRemotes(repo);
        set({ fetching: false });
        showNotice(t("notice.fetched"));
        await get().loadBranches();
      } catch (error) {
        set({ fetching: false, error: error as AppError });
      }
    },

    pullChanges: async () => {
      const { repo } = get();
      if (!repo) return;
      try {
        set({ syncing: true, error: null });
        const outcome = await ipc.pullCurrent(repo);
        set({ syncing: false, selection: null, diff: null, ...resetHistory });
        showNotice(outcome.conflict ? t("notice.pullConflict") : t("notice.pulled"));
        await get().refresh();
        await get().loadBranches();
        if (get().view === "history") {
          await get().loadHistory();
        }
      } catch (error) {
        set({ syncing: false, error: error as AppError });
        await get().refresh();
      }
    },

    pushChanges: async (force = false) => {
      const { repo, status } = get();
      if (!repo) return;
      const hadUpstream = Boolean(status?.upstream);
      try {
        set({ syncing: true, error: null });
        await ipc.pushCurrent(repo, force);
        set({ syncing: false, forcePushPending: false });
        showNotice(
          force
            ? t("notice.forcePushed")
            : hadUpstream
              ? t("notice.pushed")
              : t("notice.pushedNew"),
        );
        await get().refresh();
      } catch (error) {
        set({ syncing: false });
        const appError = error as AppError;
        // 普通推送因为历史被改写被拒：不当作错误，交给界面询问是否强制推送
        if (!force && isNonFastForward(appError)) {
          set({ forcePushPending: true });
        } else {
          set({ error: appError });
        }
        await get().refresh();
      }
    },

    requestForcePush: () => set({ forcePushPending: true }),
    dismissForcePush: () => set({ forcePushPending: false }),

    toggleTerminal: () => set({ terminalOpen: !get().terminalOpen }),
    closeTerminal: () => set({ terminalOpen: false }),
    notify: (text) => showNotice(text),

    checkoutRemote: async (remote, branch) => {
      const { repo } = get();
      if (!repo) return;
      try {
        set({ error: null });
        await ipc.checkoutRemoteBranch(repo, remote, branch);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t("notice.checkedOut", { branch }));
        await get().refresh();
        await get().loadBranches();
        if (get().view === "history") {
          await get().loadHistory();
        }
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
      }
    },

    switchBranch: async (branch) => {
      const { repo } = get();
      if (!repo) return;
      try {
        set({ error: null });
        await ipc.checkoutBranch(repo, branch);
        // 历史列表属于旧分支，清掉；如果当前正在看历史会自动重新加载。
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t("notice.switched", { branch }));
        await get().refresh();
        await get().loadBranches();
        if (get().view === "history") {
          await get().loadHistory();
        }
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    createBranch: async (branch) => {
      const { repo } = get();
      if (!repo) return false;
      const name = branch.trim();
      if (!name) return false;

      try {
        set({ error: null });
        await ipc.createBranch(repo, name);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t("notice.created", { name }));
        await get().refresh();
        await get().loadBranches();
        if (get().view === "history") {
          await get().loadHistory();
        }
        return true;
      } catch (error) {
        set({ error: error as AppError });
        return false;
      }
    },

    deleteBranch: async (branch, force) => {
      const { repo } = get();
      if (!repo) return false;
      try {
        set({ error: null });
        await ipc.deleteBranch(repo, branch, force);
        showNotice(t("notice.deletedBranch", { branch }));
        await get().loadBranches();
        return true;
      } catch (error) {
        set({ error: error as AppError });
        await get().loadBranches();
        return false;
      }
    },

    mergeBranch: async (branch) => {
      const { repo } = get();
      if (!repo) return false;
      try {
        set({ error: null });
        const outcome = await ipc.mergeBranch(repo, branch);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(
          outcome.conflict
            ? t("notice.mergedConflict", { branch })
            : t("notice.merged", { branch }),
        );
        await get().refresh();
        await get().loadBranches();
        if (get().view === "history") {
          await get().loadHistory();
        }
        return !outcome.conflict;
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
        return false;
      }
    },

    abortMerge: async () => {
      const { repo } = get();
      if (!repo) return;
      try {
        await ipc.abortMerge(repo);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t("notice.mergeAborted"));
        await get().refresh();
        if (get().view === "history") {
          await get().loadHistory();
        }
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    rebaseBranch: async (branch) => {
      const { repo } = get();
      if (!repo) return false;
      try {
        set({ error: null });
        const outcome = await ipc.rebaseBranch(repo, branch);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(
          outcome.conflict
            ? t("notice.rebasedConflict", { branch })
            : t("notice.rebased", { branch }),
        );
        await get().refresh();
        await get().loadBranches();
        if (get().view === "history") {
          await get().loadHistory();
        }
        return !outcome.conflict;
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
        return false;
      }
    },

    abortRebase: async () => {
      const { repo } = get();
      if (!repo) return;
      try {
        await ipc.abortRebase(repo);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t("notice.rebaseAborted"));
        await get().refresh();
        if (get().view === "history") {
          await get().loadHistory();
        }
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    cherryPick: async (hash) => {
      const { repo } = get();
      if (!repo) return false;
      try {
        set({ error: null });
        const outcome = await ipc.cherryPick(repo, hash);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(outcome.conflict ? t("notice.cherryConflict") : t("notice.cherryPicked"));
        await get().refresh();
        await get().loadBranches();
        await get().loadHistory();
        return !outcome.conflict;
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
        return false;
      }
    },

    abortCherryPick: async () => {
      const { repo } = get();
      if (!repo) return;
      try {
        await ipc.abortCherryPick(repo);
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t("notice.cherryAborted"));
        await get().refresh();
        await get().loadHistory();
      } catch (error) {
        set({ error: error as AppError });
      }
    },

    resetTo: async (hash, mode) => {
      const { repo } = get();
      if (!repo) return false;
      try {
        set({ error: null });
        await ipc.resetTo(repo, hash, mode);
        // HEAD 变了：工作区、分支、历史都要重新读，历史页会自动选中新的 HEAD。
        set({ selection: null, diff: null, ...resetHistory });
        showNotice(t(`notice.reset.${mode}`, { hash: hash.slice(0, 7) }));
        await get().refresh();
        await get().loadBranches();
        await get().loadHistory();
        return true;
      } catch (error) {
        set({ error: error as AppError });
        await get().refresh();
        return false;
      }
    },

    setView: (view) => {
      set({ view });
      // 每次进入历史页都重新加载，避免切分支/外部提交后看到旧数据。
      if (view === "history") {
        void get().loadHistory();
      }
    },

    loadHistory: async () => {
      const { repo } = get();
      if (!repo) return;
      set({ historyLoading: true });
      try {
        const commits = await ipc.repoLog(repo, 100);
        set({ commits, historyLoading: false });

        const current = get().selectedCommit;
        const keep = current ? commits.find((item) => item.hash === current.hash) : undefined;
        if (keep) {
          set({ selectedCommit: keep });
        } else if (commits.length > 0) {
          await get().selectCommit(commits[0]);
        } else {
          set({ ...resetHistory });
        }
      } catch (error) {
        set({ historyLoading: false, error: error as AppError });
      }
    },

    selectCommit: async (commit) => {
      const { repo } = get();
      if (!repo) return;
      set({
        selectedCommit: commit,
        commitFiles: [],
        commitFilesLoading: true,
        selectedCommitFile: null,
        commitDiff: null,
      });
      try {
        const files = await ipc.commitFiles(repo, commit.hash);
        if (get().selectedCommit?.hash !== commit.hash) return;
        set({ commitFiles: files, commitFilesLoading: false });
        if (files.length > 0) {
          await get().selectCommitFile(files[0].path);
        }
      } catch (error) {
        set({ commitFilesLoading: false, error: error as AppError });
      }
    },

    selectCommitFile: async (path) => {
      const { repo, selectedCommit } = get();
      if (!repo || !selectedCommit) return;
      const hash = selectedCommit.hash;
      set({ selectedCommitFile: path, commitDiff: null, commitDiffLoading: true });
      try {
        const diff = await ipc.commitDiff(repo, hash, path);
        if (get().selectedCommit?.hash !== hash || get().selectedCommitFile !== path) return;
        set({ commitDiff: diff, commitDiffLoading: false });
      } catch (error) {
        set({ commitDiffLoading: false, error: error as AppError });
      }
    },

    dismissError: () => set({ error: null }),
    dismissNotice: () => set({ notice: null }),
  };
});
