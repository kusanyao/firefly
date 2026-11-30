import { useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";
import type { ConflictSide } from "../types";

/** 冲突文件的解决视图：按冲突块双栏展示，可逐块选择或整文件采用某一侧。 */
export function ConflictView() {
  const conflict = useRepo((s) => s.conflict);
  const loading = useRepo((s) => s.conflictLoading);
  const t = useT();

  if (loading || !conflict) {
    return (
      <div className="diff-empty">{loading ? t("common.loading") : t("conflict.none")}</div>
    );
  }

  const resolve = (block: number, side: ConflictSide) => {
    void useRepo.getState().resolveConflictBlock(block, side);
  };

  return (
    <>
      <div className="diff-head">
        <span className="diff-path" title={conflict.path}>
          {conflict.path}
        </span>
        <span className="tag tag-conflict">{t("conflict.tag")}</span>
        <span className="muted">
          {conflict.unresolved > 0
            ? t("conflict.remaining", { count: conflict.unresolved })
            : t("conflict.cleared")}
        </span>

        <span className="spacer" />

        <button
          className="btn btn-sm"
          onClick={() => void useRepo.getState().takeConflictSide("ours")}
        >
          {t("conflict.takeOursAll")}
        </button>
        <button
          className="btn btn-sm"
          onClick={() => void useRepo.getState().takeConflictSide("theirs")}
        >
          {t("conflict.takeTheirsAll")}
        </button>
        {!conflict.missing && (
          <button
            className="btn btn-sm btn-primary"
            onClick={() => void useRepo.getState().markResolved()}
          >
            {t("conflict.markResolved")}
          </button>
        )}
      </div>

      <div className="conflict-body">
        {conflict.missing ? (
          <div className="diff-empty">{t("conflict.missing")}</div>
        ) : conflict.binary ? (
          <div className="diff-empty">{t("conflict.binary")}</div>
        ) : conflict.tooLarge ? (
          <div className="diff-empty">{t("conflict.tooLarge")}</div>
        ) : (
          conflict.segments.map((segment, index) => {
            if (segment.kind !== "block" || !segment.block) {
              return (
                <pre className="conflict-context" key={`c${index}`}>
                  {segment.lines.join("\n")}
                </pre>
              );
            }

            const block = segment.block;
            return (
              <div className="conflict-block" key={`b${index}`}>
                <div className="conflict-side ours">
                  <div className="conflict-side-head">
                    <span className="conflict-label">{block.oursLabel || t("conflict.ours")}</span>
                    <button className="btn btn-sm" onClick={() => resolve(block.index, "ours")}>
                      {t("conflict.takeOurs")}
                    </button>
                  </div>
                  <pre className="conflict-code">{block.ours.join("\n")}</pre>
                </div>

                <div className="conflict-side theirs">
                  <div className="conflict-side-head">
                    <span className="conflict-label">
                      {block.theirsLabel || t("conflict.theirs")}
                    </span>
                    <button className="btn btn-sm" onClick={() => resolve(block.index, "theirs")}>
                      {t("conflict.takeTheirs")}
                    </button>
                  </div>
                  <pre className="conflict-code">{block.theirs.join("\n")}</pre>
                </div>

                <div className="conflict-footer">
                  <button className="btn btn-sm" onClick={() => resolve(block.index, "both")}>
                    {t("conflict.keepBoth")}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
