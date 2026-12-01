import { useEffect, useState } from "react";
import { Cherry, RotateCcw } from "lucide-react";
import { useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";
import type { CommitSummary, ResetMode } from "../types";

interface CommitContextMenuProps {
  commit: CommitSummary;
  x: number;
  y: number;
  onClose: () => void;
}

/** 提交行的右键菜单：遴选 / 重置，以及它们各自的确认弹窗。 */
export function CommitContextMenu({ commit, x, y, onClose }: CommitContextMenuProps) {
  const status = useRepo((s) => s.status);
  const t = useT();
  const [action, setAction] = useState<null | "cherry" | "reset">(null);

  const operationBusy = Boolean(
    status?.merging || status?.rebasing || status?.cherryPicking,
  );
  const isHead = status?.head === commit.hash;
  const dirtyCount = status?.entries.length ?? 0;

  // 菜单还开着时：点外面或按 Esc 关掉
  useEffect(() => {
    if (action) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".context-menu")) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [action, onClose]);

  // 靠近窗口边缘时往回挪，避免菜单被裁掉
  const left = Math.max(4, Math.min(x, window.innerWidth - 190));
  const top = Math.max(4, Math.min(y, window.innerHeight - 110));

  return (
    <>
      {!action && (
        <div
          className="context-menu"
          style={{ left, top }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            className="context-menu-item"
            disabled={operationBusy}
            onClick={() => setAction("cherry")}
          >
            <Cherry size={13} />
            {t("history.actions.cherry")}
          </button>
          <button
            className="context-menu-item"
            disabled={operationBusy || isHead}
            title={isHead ? t("history.actions.resetAtHead") : undefined}
            onClick={() => setAction("reset")}
          >
            <RotateCcw size={13} />
            {t("history.actions.reset")}
          </button>
        </div>
      )}

      {action === "cherry" && (
        <div className="modal-backdrop" onMouseDown={onClose}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">{t("cherry.title", { hash: commit.shortHash })}</div>
            <div className="modal-body">{t("cherry.body")}</div>
            <div className="modal-actions">
              <button className="btn" onClick={onClose}>
                {t("common.cancel")}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const hash = commit.hash;
                  onClose();
                  void useRepo.getState().cherryPick(hash);
                }}
              >
                {t("cherry.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {action === "reset" && (
        <div className="modal-backdrop" onMouseDown={onClose}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">{t("reset.title", { hash: commit.shortHash })}</div>
            <div className="modal-body">
              {t("reset.body", { subject: commit.subject || t("history.noMessage") })}
            </div>
            <div className="reset-options">
              {(
                [
                  {
                    mode: "soft",
                    title: t("reset.soft.title"),
                    flag: "--soft",
                    desc: t("reset.soft.desc"),
                  },
                  {
                    mode: "mixed",
                    title: t("reset.mixed.title"),
                    flag: "--mixed",
                    desc: t("reset.mixed.desc"),
                  },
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
                    onClose();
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
              <button className="btn" onClick={onClose}>
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
