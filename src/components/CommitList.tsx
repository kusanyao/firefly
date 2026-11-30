import { formatWhen } from "../lib/format";
import { useT } from "../lib/i18n";
import { parseRef } from "../lib/refs";
import { useRepo } from "../stores/repo";

export function CommitList() {
  const commits = useRepo((s) => s.commits);
  const selected = useRepo((s) => s.selectedCommit);
  const loading = useRepo((s) => s.historyLoading);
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
              title={`${commit.subject}\n${commit.author}`}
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
    </aside>
  );
}
