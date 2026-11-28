import { useState } from "react";
import { Cherry, RotateCcw } from "lucide-react";
import { useRepo } from "../stores/repo";
import type { ResetMode } from "../types";

/** 历史页左栏底部操作条：作用于当前选中的提交。 */
export function HistoryActions() {
  const commit = useRepo((s) => s.selectedCommit);
  const status = useRepo((s) => s.status);
  const [pendingCherry, setPendingCherry] = useState(false);
  const [pendingReset, setPendingReset] = useState(false);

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
        title="把选中的提交遴选到当前分支"
      >
        <Cherry size={13} />
        遴选
      </button>
      <button
        className="btn btn-sm"
        disabled={!commit || operationBusy || isHead}
        onClick={() => setPendingReset(true)}
        title={isHead ? "已经是当前提交" : "把当前分支重置到选中的提交"}
      >
        <RotateCcw size={13} />
        重置
      </button>

      {commit && pendingCherry && (
        <div className="modal-backdrop" onMouseDown={() => setPendingCherry(false)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">遴选 {commit.shortHash} 到当前分支？</div>
            <div className="modal-body">
              会在当前分支创建一个内容相同的新提交。工作区有未提交改动时 git 可能拒绝；
              出现冲突时会停在遴选状态，可中止。
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingCherry(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const hash = commit.hash;
                  setPendingCherry(false);
                  void useRepo.getState().cherryPick(hash);
                }}
              >
                遴选
              </button>
            </div>
          </div>
        </div>
      )}

      {commit && pendingReset && (
        <div className="modal-backdrop" onMouseDown={() => setPendingReset(false)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">重置到 {commit.shortHash}</div>
            <div className="modal-body">
              把当前分支指针移动到「{commit.subject || "(无提交信息)"}」。这条提交之后的提交会从历史里消失，
              但仍可以在 git reflog 里找回。选择如何处理之后的改动：
            </div>
            <div className="reset-options">
              {(
                [
                  {
                    mode: "soft",
                    title: "软重置",
                    flag: "--soft",
                    desc: "改动全部留在暂存区，工作区不变",
                  },
                  {
                    mode: "mixed",
                    title: "混合重置",
                    flag: "--mixed",
                    desc: "改动留在工作区，但不再暂存",
                  },
                  {
                    mode: "hard",
                    title: "硬重置",
                    flag: "--hard",
                    desc: `丢弃暂存区和工作区的改动，未跟踪文件不受影响${
                      dirtyCount > 0 ? `（当前 ${dirtyCount} 个文件的改动会丢失）` : ""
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
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
