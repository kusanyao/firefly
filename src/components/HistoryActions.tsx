import { useState } from "react";
import { Cherry, RotateCcw } from "lucide-react";
import { useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";
import type { ResetMode } from "../types";

/** 历史页左栏底部操作条：作用于当前选中的提交。 */
export function HistoryActions() {
  const commit = useRepo((s) => s.selectedCommit);
  const status = useRepo((s) => s.status);
  const [pendingCherry, setPendingCherry] = useState(false);
  const [pendingReset, setPendingReset] = useState(false);
  const t = useT();

  const operationBusy = Boolean(
    status?.merging || status?.rebasing || status?.cherryPicking,
  );
  const isHead = Boolean(commit && status?.head === commit.hash);
  const dirtyCount = status?.entries.length ?? 0;

  return (
    <div className="history-actions">
      <button
        className="btn btn-sm"
        disabled={!commit || operationBusy}
        onClick={() => setPendingCherry(true)}
        title={t("history.actions.cherryTitle")}
      >
        <Cherry size={13} />
        {t("history.actions.cherry")}
      </button>
      <button
        className="btn btn-sm"
        disabled={!commit || operationBusy || isHead}
        onClick={() => setPendingReset(true)}
        title={isHead ? t("history.actions.resetAtHead") : t("history.actions.resetTitle")}
      >
        <RotateCcw size={13} />
        {t("history.actions.reset")}
      </button>

      {commit && pendingCherry && (
        <div className="modal-backdrop" onMouseDown={() => setPendingCherry(false)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {t("cherry.title", { hash: commit.shortHash })}
            </div>
            <div className="modal-body">{t("cherry.body")}</div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingCherry(false)}>
                {t("common.cancel")}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const hash = commit.hash;
                  setPendingCherry(false);
                  void useRepo.getState().cherryPick(hash);
                }}
              >
                {t("cherry.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {commit && pendingReset && (
        <div className="modal-backdrop" onMouseDown={() => setPendingReset(false)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">{t("reset.title", { hash: commit.shortHash })}</div>
            <div className="modal-body">
              {t("reset.body", { subject: commit.subject || t("history.noMessage") })}
            </div>
            <div className="reset-options">
              {(
                [
                  { mode: "soft", title: t("reset.soft.title"), flag: "--soft", desc: t("reset.soft.desc") },
                  { mode: "mixed", title: t("reset.mixed.title"), flag: "--mixed", desc: t("reset.mixed.desc") },
                  {
                    mode: "hard",
                    title: t("reset.hard.title"),
                    flag: "--hard",
                    desc: `${t("reset.hard.desc")}${
                      dirtyCount > 0 ? t("reset.hard.dirty", { count: dirtyCount }) : ""
                    }`,
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.mode}
                  className={`reset-option${option.mode === "hard" ? " danger" : ""}`}
                  onClick={() => {
                    const hash = commit.hash;
                    setPendingReset(false);
                    void useRepo.getState().resetTo(hash, option.mode as ResetMode);
                  }}
                >
                  <span className="reset-option-title">
                    {option.title}
                    <span className="reset-flag">{option.flag}</span>
                  </span>
                  <span className="reset-option-desc">{option.desc}</span>
                </button>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingReset(false)}>
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
