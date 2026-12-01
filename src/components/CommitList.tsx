import { useState } from "react";
import { formatWhen } from "../lib/format";
import { useT } from "../lib/i18n";
import { parseRef } from "../lib/refs";
import { useRepo } from "../stores/repo";
import type { CommitSummary } from "../types";
import { CommitContextMenu } from "./CommitContextMenu";

export function CommitList() {
  const commits = useRepo((s) => s.commits);
  const selected = useRepo((s) => s.selectedCommit);
  const loading = useRepo((s) => s.historyLoading);
  const [contextMenu, setContextMenu] = useState<{
    commit: CommitSummary;
    x: number;
    y: number;
  } | null>(null);
  const t = useT();

  return (
    <aside className="commit-list">
      <div className="section-head">
        <span>
          {t("history.title")} <span className="muted">({commits.length})</span>
        </span>
        {loading && <span className="muted">{t("common.loading")}</span>}
      </div>

      <div className="commit-body">
        {!loading && commits.length === 0 && <div className="section-empty">{t("history.empty")}</div>}

        {commits.map((commit) => {
          const refs = commit.refs
            ? commit.refs
                .split(",")
                .map((ref) => ref.trim())
                .filter(Boolean)
            : [];

          return (
            <div
              key={commit.hash}
              className={`commit-row${selected?.hash === commit.hash ? " selected" : ""}`}
              onClick={() => void useRepo.getState().selectCommit(commit)}
              onContextMenu={(event) => {
                event.preventDefault();
                // 右键也算选中这条提交，右侧详情会跟着切过去
                void useRepo.getState().selectCommit(commit);
                setContextMenu({ commit, x: event.clientX, y: event.clientY });
              }}
              title={[commit.subject, commit.body, commit.author].filter(Boolean).join("\n\n")}
            >
              <div className="commit-main">
                <div className="commit-subject">
                  {commit.subject || t("history.noMessage")}
                </div>
                <div className="commit-meta">
                  {refs.map((raw) => {
                    const badge = parseRef(raw);
                    return (
                      <span className={`ref ref-${badge.kind}`} key={raw}>
                        {badge.label}
                      </span>
                    );
                  })}
                  <span className="commit-hash">{commit.shortHash}</span>
                  <span className="commit-author">{commit.author}</span>
                  <span className="commit-when">{formatWhen(commit.timestamp)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {contextMenu && (
        <CommitContextMenu
          commit={contextMenu.commit}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
        />
      )}
    </aside>
  );
}
