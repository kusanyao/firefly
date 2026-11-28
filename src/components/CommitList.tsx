import { formatWhen } from "../lib/format";
import { parseRef } from "../lib/refs";
import { useRepo } from "../stores/repo";

export function CommitList() {
  const commits = useRepo((s) => s.commits);
  const selected = useRepo((s) => s.selectedCommit);
  const loading = useRepo((s) => s.historyLoading);

  return (
    <aside className="commit-list">
      <div className="section-head">
        <span>
          提交 <span className="muted">({commits.length})</span>
        </span>
        {loading && <span className="muted">加载中…</span>}
      </div>

      <div className="commit-body">
        {!loading && commits.length === 0 && <div className="section-empty">还没有提交</div>}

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
                <div className="commit-subject">{commit.subject || "(无提交信息)"}</div>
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
