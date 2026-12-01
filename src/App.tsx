import { lazy, Suspense, useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { ChangesPane } from "./components/ChangesPane";
import { CommitDetail } from "./components/CommitDetail";
import { DiffView } from "./components/DiffView";
import { HistoryPane } from "./components/HistoryPane";
import { RepoBar } from "./components/RepoBar";

// xterm.js 体积不小，按需懒加载：不打开终端就不加载这部分代码
const TerminalPanel = lazy(() =>
  import("./components/TerminalPanel").then((module) => ({ default: module.TerminalPanel })),
);
import { groupChanges } from "./lib/changes";
import { useT } from "./lib/i18n";
import { useRepo } from "./stores/repo";

export default function App() {
  const ready = useRepo((s) => s.ready);
  const repo = useRepo((s) => s.repo);
  const view = useRepo((s) => s.view);
  const status = useRepo((s) => s.status);
  const terminalOpen = useRepo((s) => s.terminalOpen);
  const error = useRepo((s) => s.error);
  const notice = useRepo((s) => s.notice);
  const dirtyCount = status?.entries.length ?? 0;
  const t = useT();

  useEffect(() => {
    void useRepo.getState().init();
  }, []);

  useEffect(() => {
    const unlisten = listen("repo://changed", () => {
      void useRepo.getState().refresh();
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useRepo.getState();
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === "TEXTAREA" || target?.tagName === "INPUT";

      if (event.key === "F5") {
        event.preventDefault();
        if (state.view === "history") {
          void state.loadHistory();
        } else {
          void state.refresh();
        }
        return;
      }

      if (
        !typing &&
        state.view === "changes" &&
        (event.key === "ArrowDown" || event.key === "ArrowUp")
      ) {
        event.preventDefault();
        moveSelection(event.key === "ArrowDown" ? 1 : -1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!ready) {
    return <div className="splash">{t("app.splash")}</div>;
  }

  return (
    <div className="app-shell">
      <RepoBar />

      {repo && (
        <nav className="view-tabs">
          <button
            className={`view-tab${view === "changes" ? " active" : ""}`}
            onClick={() => useRepo.getState().setView("changes")}
            title={dirtyCount > 0 ? t("app.tab.dirty", { count: dirtyCount }) : undefined}
          >
            {t("app.tab.changes")}
            {dirtyCount > 0 && (
              <span className="tab-badge">{dirtyCount > 99 ? "99+" : dirtyCount}</span>
            )}
          </button>
          <button
            className={`view-tab${view === "history" ? " active" : ""}`}
            onClick={() => useRepo.getState().setView("history")}
          >
            {t("app.tab.history")}
          </button>
        </nav>
      )}

      {repo ? (
        view === "changes" ? (
          <div className="workspace">
            <ChangesPane />
            <main className="main">
              <DiffView />
            </main>
          </div>
        ) : (
          <div className="workspace">
            <HistoryPane />
            <CommitDetail />
          </div>
        )
      ) : (
        <div className="empty-state">
          <h2>{t("app.empty.title")}</h2>
          <p>{t("app.empty.tagline")}</p>
          <p className="muted">{t("app.empty.hint")}</p>
        </div>
      )}

      {repo && terminalOpen && (
        <Suspense fallback={null}>
          <TerminalPanel repo={repo} />
        </Suspense>
      )}

      {notice && <div className="toast">{notice}</div>}

      {error && (
        <div className="error-bar">
          <div className="error-main">
            <strong>{error.message}</strong>
            {error.detail && (
              <details>
                <summary>{t("app.error.details")}</summary>
                <pre>{error.detail}</pre>
              </details>
            )}
          </div>
          <button className="icon-btn" onClick={() => useRepo.getState().dismissError()}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function moveSelection(delta: number) {
  const { status, selection, select } = useRepo.getState();
  const rows = groupChanges(status).all;
  if (rows.length === 0) return;

  const current = selection
    ? rows.findIndex(
        (row) => row.entry.path === selection.path && row.staged === selection.staged,
      )
    : -1;
  const nextIndex = Math.min(Math.max(current + delta, 0), rows.length - 1);
  const next = rows[nextIndex];
  if (next) void select(next.entry.path, next.staged);
}
