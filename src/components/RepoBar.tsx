import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Cherry,
  ChevronDown,
  CircleHelp,
  Cloud,
  Copy,
  FolderOpen,
  GitBranch,
  GitMerge,
  GitPullRequestArrow,
  Plus,
  RefreshCw,
  SquareTerminal,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { copyText } from "../lib/clipboard";
import { formatWhen } from "../lib/format";
import { useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";
import type { RemoteBranch } from "../types";
import { AboutDialog } from "./AboutDialog";
import { CherryPicker } from "./CherryPicker";
import { ThemePanel } from "./ThemePanel";

type PendingSwitch =
  | { kind: "local"; name: string }
  | { kind: "remote"; remote: string; branch: string };

export function RepoBar() {
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const recent = useRepo((s) => s.recent);
  const busy = useRepo((s) => s.busy);
  const branches = useRepo((s) => s.branches);
  const remotes = useRepo((s) => s.remotes);
  const branchesLoading = useRepo((s) => s.branchesLoading);
  const fetching = useRepo((s) => s.fetching);
  const syncing = useRepo((s) => s.syncing);
  const forcePushPending = useRepo((s) => s.forcePushPending);
  const terminalOpen = useRepo((s) => s.terminalOpen);
  const t = useT();

  const [menuOpen, setMenuOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [query, setQuery] = useState("");
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);
  const [pendingMerge, setPendingMerge] = useState<string | null>(null);
  const [pendingRebase, setPendingRebase] = useState<string | null>(null);
  const [pendingAbort, setPendingAbort] = useState<
    null | "merge" | "rebase" | "cherry-pick"
  >(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [cherryOpen, setCherryOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = () => {
    setMenuOpen(false);
    setCreating(false);
    setNewName("");
    setQuery("");
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [menuOpen]);

  const pickRepo = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: t("repo.pickTitle"),
      });
      if (typeof selected === "string") {
        void useRepo.getState().openRepo(selected);
      }
    } catch {
      // 用户取消或对话框不可用时不打扰
    }
  };

  const openRecent = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    event.target.value = "";
    if (value) void useRepo.getState().openRepo(value);
  };

  const toggleMenu = () => {
    if (menuOpen) {
      closeMenu();
      return;
    }
    setQuery("");
    setMenuOpen(true);
    void useRepo.getState().loadBranches();
  };

  const chooseBranch = (name: string, current: boolean) => {
    closeMenu();
    if (current) return;

    // 有未提交改动时先确认一次，避免把改动意外带到别的分支。
    const dirty = (useRepo.getState().status?.entries.length ?? 0) > 0;
    if (dirty) {
      setPendingSwitch({ kind: "local", name });
      return;
    }
    void useRepo.getState().switchBranch(name);
  };

  const chooseRemote = (item: RemoteBranch) => {
    closeMenu();

    // 已存在同名本地分支时直接切换，避免 checkout 报「分支已存在」。
    const local = useRepo.getState().branches.find((branch) => branch.name === item.branch);
    if (local) {
      chooseBranch(local.name, local.current);
      return;
    }

    const dirty = (useRepo.getState().status?.entries.length ?? 0) > 0;
    const target: PendingSwitch = {
      kind: "remote",
      remote: item.remote,
      branch: item.branch,
    };
    if (dirty) {
      setPendingSwitch(target);
      return;
    }
    void useRepo.getState().checkoutRemote(item.remote, item.branch);
  };

  const chooseMerge = (name: string) => {
    closeMenu();
    setPendingMerge(name);
  };

  const chooseRebase = (name: string) => {
    closeMenu();
    setPendingRebase(name);
  };

  const confirmSwitch = () => {
    const target = pendingSwitch;
    setPendingSwitch(null);
    if (!target) return;
    if (target.kind === "local") {
      void useRepo.getState().switchBranch(target.name);
    } else {
      void useRepo.getState().checkoutRemote(target.remote, target.branch);
    }
  };

  const confirmMerge = () => {
    const name = pendingMerge;
    setPendingMerge(null);
    if (name) void useRepo.getState().mergeBranch(name);
  };

  const confirmRebase = () => {
    const name = pendingRebase;
    setPendingRebase(null);
    if (name) void useRepo.getState().rebaseBranch(name);
  };

  const confirmDelete = (force: boolean) => {
    const name = pendingDelete;
    setPendingDelete(null);
    if (name) void useRepo.getState().deleteBranch(name, force);
  };

  const confirmAbort = () => {
    const action = pendingAbort;
    setPendingAbort(null);
    if (action === "merge") void useRepo.getState().abortMerge();
    if (action === "rebase") void useRepo.getState().abortRebase();
    if (action === "cherry-pick") void useRepo.getState().abortCherryPick();
  };

  const branch = status
    ? status.detached
      ? t("branch.detached")
      : (status.branch ?? "—")
    : "";
  const ahead = status?.ahead ?? 0;
  const behind = status?.behind ?? 0;
  const dirty = (status?.entries.length ?? 0) > 0;
  const merging = status?.merging ?? false;
  const rebasing = status?.rebasing ?? false;
  const cherryPicking = status?.cherryPicking ?? false;

  const keyword = query.trim().toLowerCase();
  const filteredBranches = keyword
    ? branches.filter((item) => item.name.toLowerCase().includes(keyword))
    : branches;
  const filteredRemotes = keyword
    ? remotes.filter((item) => item.name.toLowerCase().includes(keyword))
    : remotes;

  return (
    <header className="repo-bar">
      <button className="btn" onClick={() => void pickRepo()} disabled={busy}>
        <FolderOpen size={14} />
        {t("repo.open")}
      </button>

      {recent.length > 0 && (
        <select
          className="select recent-select"
          value=""
          onChange={openRecent}
          title={t("repo.recentTitle")}
        >
          <option value="">{t("repo.recent")}</option>
          {recent.map((path) => (
            <option key={path} value={path}>
              {path}
            </option>
          ))}
        </select>
      )}

      <div className="repo-path" title={repo ?? undefined}>
        {repo ?? t("repo.none")}
      </div>

      {status && (
        <div className="branch-wrap" ref={menuRef}>
          <button className="branch-btn" onClick={toggleMenu} title={t("branch.title")}>
            <GitBranch size={13} />
            <span className="branch-label">{branch}</span>
            <ChevronDown size={12} />
          </button>

          {(merging || rebasing || cherryPicking) && (
            <span className="merge-chip">
              {merging ? (
                <GitMerge size={11} />
              ) : rebasing ? (
                <GitPullRequestArrow size={11} />
              ) : (
                <Cherry size={11} />
              )}
              {merging
                ? t("branch.merging")
                : rebasing
                  ? t("branch.rebasing")
                  : t("branch.cherryPicking")}
              <button
                className="merge-abort"
                onClick={() =>
                  setPendingAbort(
                    merging ? "merge" : rebasing ? "rebase" : "cherry-pick",
                  )
                }
              >
                {t("branch.abort")}
              </button>
            </span>
          )}

          {(ahead > 0 || behind > 0) && (
            <span className="branch-ab muted">
              {ahead > 0 ? `↑${ahead}` : ""}
              {behind > 0 ? ` ↓${behind}` : ""}
            </span>
          )}

          {menuOpen && (
            <div className="branch-menu">
              <div className="branch-menu-head">
                <span>
                  {t("branch.switch")}{" "}
                  {branchesLoading && <span className="muted">{t("common.loading")}</span>}
                </span>
                <button
                  className="icon-btn branch-fetch"
                  title={t("branch.fetch")}
                  disabled={fetching}
                  onClick={() => void useRepo.getState().fetchRemotes()}
                >
                  <RefreshCw size={13} />
                </button>
              </div>
              <div className="branch-search">
                <input
                  autoFocus
                  className="branch-input"
                  value={query}
                  placeholder={t("branch.search")}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      closeMenu();
                    }
                  }}
                />
              </div>

              <div className="branch-menu-list">
                {keyword && (
                  <div className="branch-subhead">
                    {t("branch.local", { count: filteredBranches.length })}
                  </div>
                )}
                {filteredBranches.map((item) => (
                  <div
                    key={item.name}
                    className={`branch-item${item.current ? " current" : ""}`}
                  >
                    <button
                      className="branch-pick"
                      onClick={() => chooseBranch(item.name, item.current)}
                      title={
                        item.upstream
                          ? t("branch.upstreamTitle", { upstream: item.upstream })
                          : undefined
                      }
                    >
                      <span className="branch-check">
                        {item.current ? <Check size={12} /> : null}
                      </span>
                      <span className="branch-name-col">
                        <span className="branch-item-name">{item.name}</span>
                        {item.lastSubject && (
                          <span className="branch-subject">{item.lastSubject}</span>
                        )}
                      </span>
                      {item.lastCommit > 0 && (
                        <span className="branch-when">{formatWhen(item.lastCommit)}</span>
                      )}
                    </button>
                    <button
                      className="branch-action"
                      title={t("branch.copy")}
                      onClick={(event) => {
                        event.stopPropagation();
                        void (async () => {
                          const ok = await copyText(item.name);
                          if (ok) {
                            useRepo.getState().notify(t("branch.copied", { name: item.name }));
                          }
                        })();
                      }}
                    >
                      <Copy size={12} />
                    </button>
                    {!item.current && !merging && !rebasing && !cherryPicking && (
                      <>
                        <button
                          className="branch-action"
                          title={t("branch.mergeTo", { branch })}
                          onClick={(event) => {
                            event.stopPropagation();
                            chooseMerge(item.name);
                          }}
                        >
                          <GitMerge size={12} />
                        </button>
                        <button
                          className="branch-action"
                          title={t("branch.rebaseOnto", { branch })}
                          onClick={(event) => {
                            event.stopPropagation();
                            chooseRebase(item.name);
                          }}
                        >
                          <GitPullRequestArrow size={12} />
                        </button>
                        <button
                          className="branch-action danger"
                          title={t("branch.delete", { name: item.name })}
                          onClick={(event) => {
                            event.stopPropagation();
                            setPendingDelete(item.name);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {!keyword && !branchesLoading && branches.length === 0 && (
                  <div className="branch-empty">{t("branch.noLocal")}</div>
                )}
                {keyword && filteredBranches.length === 0 && filteredRemotes.length > 0 && (
                  <div className="branch-empty">{t("branch.noMatchLocal")}</div>
                )}

                {filteredRemotes.length > 0 && (
                  <>
                    <div className="branch-subhead">
                      {keyword
                        ? t("branch.remoteCount", { count: filteredRemotes.length })
                        : t("branch.remote")}
                    </div>
                    {filteredRemotes.map((item) => (
                      <div key={item.name} className="branch-item">
                        <button
                          className="branch-pick"
                          onClick={() => chooseRemote(item)}
                          title={t("branch.checkoutRemote", { branch: item.branch })}
                        >
                          <span className="branch-check">
                            <Cloud size={11} />
                          </span>
                          <span className="branch-name-col">
                            <span className="branch-item-name">{item.name}</span>
                          </span>
                        </button>
                      </div>
                    ))}
                  </>
                )}

                {keyword && filteredBranches.length === 0 && filteredRemotes.length === 0 && (
                  <div className="branch-empty">{t("branch.noMatch")}</div>
                )}
              </div>

              <button
                className="branch-create-btn"
                onClick={() => {
                  closeMenu();
                  setCherryOpen(true);
                }}
              >
                <Cherry size={12} />
                {t("branch.pickCommits")}
              </button>

              <button
                className="branch-create-btn danger"
                onClick={() => {
                  closeMenu();
                  useRepo.getState().requestForcePush();
                }}
              >
                <UploadCloud size={12} />
                {t("branch.forcePush")}
              </button>

              {creating ? (
                <div className="branch-create">
                  <input
                    autoFocus
                    className="branch-input"
                    value={newName}
                    placeholder={t("branch.newName")}
                    onChange={(event) => setNewName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void (async () => {
                          const ok = await useRepo.getState().createBranch(newName);
                          if (ok) closeMenu();
                        })();
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        setCreating(false);
                        setNewName("");
                      }
                    }}
                  />
                </div>
              ) : (
                <button
                  className="branch-create-btn"
                  onClick={() => {
                    setCreating(true);
                    setNewName("");
                  }}
                >
                  <Plus size={12} />
                  {t("branch.newBranch")}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {status && (
        <>
          <button
            className="icon-btn"
            title={
              status.upstream
                ? t("sync.pull", { upstream: status.upstream })
                : t("sync.pullNone")
            }
            disabled={
              !status.upstream || syncing || merging || rebasing || cherryPicking
            }
            onClick={() => void useRepo.getState().pullChanges()}
          >
            <ArrowDownToLine size={14} />
          </button>
          <button
            className="icon-btn"
            title={
              status.detached
                ? t("sync.pushDetached")
                : status.upstream
                  ? t("sync.push", { upstream: status.upstream })
                  : t("sync.pushNew")
            }
            disabled={
              syncing ||
              merging ||
              rebasing ||
              cherryPicking ||
              status.detached ||
              status.initial
            }
            onClick={() => void useRepo.getState().pushChanges()}
          >
            <ArrowUpFromLine size={14} />
          </button>
        </>
      )}

      <button
        className="icon-btn"
        title={t("sync.refresh")}
        onClick={() => void useRepo.getState().refresh()}
        disabled={!repo}
      >
        <RefreshCw size={14} />
      </button>

      <button
        className={`icon-btn${terminalOpen ? " active" : ""}`}
        title={t("terminal.button")}
        disabled={!repo}
        onClick={() => useRepo.getState().toggleTerminal()}
      >
        <SquareTerminal size={14} />
      </button>

      <div className="spacer" />

      <ThemePanel />

      <button
        className="icon-btn"
        title={t("about.button")}
        onClick={() => setAboutOpen(true)}
      >
        <CircleHelp size={14} />
      </button>

      {pendingSwitch && (
        <div className="modal-backdrop" onMouseDown={() => setPendingSwitch(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {pendingSwitch.kind === "local"
                ? t("modal.switch.title", { name: pendingSwitch.name })
                : t("modal.checkout.title", {
                    remote: pendingSwitch.remote,
                    branch: pendingSwitch.branch,
                  })}
            </div>
            <div className="modal-body">
              {t("modal.switch.body")}
              {pendingSwitch.kind === "remote" ? t("modal.checkout.append") : ""}
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingSwitch(null)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-primary" onClick={confirmSwitch}>
                {pendingSwitch.kind === "local"
                  ? t("modal.switch.confirm")
                  : t("modal.checkout.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingMerge && (
        <div className="modal-backdrop" onMouseDown={() => setPendingMerge(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {t("modal.merge.title", { name: pendingMerge, branch })}
            </div>
            <div className="modal-body">
              {t("modal.merge.body")}
              {dirty ? t("modal.merge.dirty") : ""}
              {t("modal.merge.append")}
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingMerge(null)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-primary" onClick={confirmMerge}>
                {t("modal.merge.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div className="modal-backdrop" onMouseDown={() => setPendingDelete(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {t("modal.delete.title", { name: pendingDelete })}
            </div>
            <div className="modal-body">
              <p className="modal-p">
                <strong>{t("modal.delete.p1Strong")}</strong>
                <code>git branch -d</code>
                {t("modal.delete.p1")}
              </p>
              <p className="modal-p">
                <strong>{t("modal.delete.p2Strong")}</strong>
                <code>git branch -D</code>
                {t("modal.delete.p2")}
              </p>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingDelete(null)}>
                {t("common.cancel")}
              </button>
              <button className="btn" onClick={() => confirmDelete(false)}>
                {t("modal.delete.confirm")}
              </button>
              <button className="btn btn-danger" onClick={() => confirmDelete(true)}>
                {t("modal.delete.force")}
              </button>
            </div>
          </div>
        </div>
      )}

      {forcePushPending && (
        <div
          className="modal-backdrop"
          onMouseDown={() => useRepo.getState().dismissForcePush()}
        >
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">{t("forcePush.title")}</div>
            <div className="modal-body">{t("forcePush.body")}</div>
            <div className="modal-actions">
              <button className="btn" onClick={() => useRepo.getState().dismissForcePush()}>
                {t("common.cancel")}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  useRepo.getState().dismissForcePush();
                  void useRepo.getState().pushChanges(true);
                }}
              >
                {t("forcePush.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      <CherryPicker open={cherryOpen} onClose={() => setCherryOpen(false)} />
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />

      {pendingRebase && (
        <div className="modal-backdrop" onMouseDown={() => setPendingRebase(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {t("modal.rebase.title", { name: pendingRebase })}
            </div>
            <div className="modal-body">{t("modal.rebase.body")}</div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingRebase(null)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-primary" onClick={confirmRebase}>
                {t("modal.rebase.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAbort && (
        <div className="modal-backdrop" onMouseDown={() => setPendingAbort(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {t("modal.abort.title", {
                action:
                  pendingAbort === "merge"
                    ? t("modal.abort.merge")
                    : pendingAbort === "rebase"
                      ? t("modal.abort.rebase")
                      : t("modal.abort.cherry"),
              })}
            </div>
            <div className="modal-body">{t("modal.abort.body")}</div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingAbort(null)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-danger" onClick={confirmAbort}>
                {t("modal.abort.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
