import { splitPath } from "../lib/changes";
import { formatFull } from "../lib/format";
import { useT } from "../lib/i18n";
import { parseRef } from "../lib/refs";
import { useRepo } from "../stores/repo";
import { DiffBody } from "./DiffBody";

export function CommitDetail() {
  const commit = useRepo((s) => s.selectedCommit);
  const files = useRepo((s) => s.commitFiles);
  const filesLoading = useRepo((s) => s.commitFilesLoading);
  const selectedFile = useRepo((s) => s.selectedCommitFile);
  const diff = useRepo((s) => s.commitDiff);
  const diffLoading = useRepo((s) => s.commitDiffLoading);
  const t = useT();

  if (!commit) {
    return (
      <main className="main">
        <div className="diff-empty">{t("detail.selectCommit")}</div>
      </main>
    );
  }

  return (
    <main className="main commit-detail">
      <div className="commit-head">
        <div className="commit-head-main">
          <div className="commit-title">{commit.subject || t("history.noMessage")}</div>
          <div className="commit-head-meta">
            <span className="commit-hash">{commit.shortHash}</span>
            <span>{commit.author}</span>
            <span>{formatFull(commit.timestamp)}</span>
            {commit.refs && (
              <span className="commit-head-refs">
                {commit.refs.split(",").map((raw) => {
                  const badge = parseRef(raw);
                  return (
                    <span className={`ref ref-${badge.kind}`} key={raw}>
                      {badge.label}
                    </span>
                  );
                })}
              </span>
            )}
          </div>
          {commit.body && <pre className="commit-body-text">{commit.body}</pre>}
        </div>
      </div>

      <div className="commit-files">
        {filesLoading && <div className="section-empty">{t("common.loading")}</div>}
        {!filesLoading && files.length === 0 && (
          <div className="section-empty">{t("detail.noFiles")}</div>
        )}
        {files.map((file) => {
          const { dir, name } = splitPath(file.path);
          return (
            <div
              key={`${file.status}-${file.path}`}
              className={`commit-file-row${selectedFile === file.path ? " selected" : ""}`}
              onClick={() => void useRepo.getState().selectCommitFile(file.path)}
              title={file.origPath ? `${file.origPath} → ${file.path}` : file.path}
            >
              <span className={`badge badge-${file.status.toLowerCase()}`}>{file.status}</span>
              <span className="row-path">
                <span className="dir">{dir}</span>
                <span className="name">{name}</span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="commit-diff-panel">
        {diffLoading ? (
          <div className="diff-empty">{t("common.loading")}</div>
        ) : !diff ? (
          <div className="diff-empty">{t("detail.selectFile")}</div>
        ) : diff.tooLarge ? (
          <div className="diff-empty">{t("detail.tooLarge")}</div>
        ) : diff.binary ? (
          <div className="diff-empty">{t("detail.binary")}</div>
        ) : diff.hunks.length === 0 ? (
          <div className="diff-empty">{t("detail.noHunks")}</div>
        ) : (
          <DiffBody diff={diff} />
        )}
      </div>
    </main>
  );
}
