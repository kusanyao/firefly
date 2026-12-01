import { useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";
import type { Hunk } from "../types";
import { ConflictView } from "./ConflictView";
import { DiffBody } from "./DiffBody";

export function DiffView() {
  const selection = useRepo((s) => s.selection);
  const diff = useRepo((s) => s.diff);
  const loading = useRepo((s) => s.diffLoading);
  const status = useRepo((s) => s.status);
  const t = useT();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchorRef = useRef<{ hunk: number; line: number } | null>(null);

  // diff 一旦重新加载（行号可能变化），旧的选中下标就不可信了
  useEffect(() => {
    setSelected(new Set());
    anchorRef.current = null;
  }, [diff]);

  const entry = selection
    ? status?.entries.find((item) => item.path === selection.path)
    : undefined;
  const conflicted = Boolean(entry?.conflicted);

  const clearSelection = () => {
    setSelected(new Set());
    anchorRef.current = null;
  };

  const handleLineClick = (
    hunk: Hunk,
    lineIndex: number,
    event: React.MouseEvent<HTMLDivElement>,
  ) => {
    // 用户是在拖选复制代码，不要顺手把整行标记为选中
    if (window.getSelection()?.toString()) return;

    const kind = hunk.lines[lineIndex]?.kind;
    if (kind !== "add" && kind !== "del") return;

    const key = `${hunk.index}:${lineIndex}`;
    setSelected((prev) => {
      const next = new Set(prev);

      if (event.shiftKey && anchorRef.current && anchorRef.current.hunk === hunk.index) {
        const from = Math.min(anchorRef.current.line, lineIndex);
        const to = Math.max(anchorRef.current.line, lineIndex);
        for (let index = from; index <= to; index += 1) {
          const neighbor = hunk.lines[index]?.kind;
          if (neighbor === "add" || neighbor === "del") {
            next.add(`${hunk.index}:${index}`);
          }
        }
        return next;
      }

      if (event.ctrlKey || event.metaKey) {
        if (next.has(key)) next.delete(key);
        else next.add(key);
        anchorRef.current = { hunk: hunk.index, line: lineIndex };
        return next;
      }

      if (next.size === 1 && next.has(key)) {
        next.clear();
        anchorRef.current = null;
        return next;
      }

      next.clear();
      next.add(key);
      anchorRef.current = { hunk: hunk.index, line: lineIndex };
      return next;
    });
  };

  const applySelected = async () => {
    if (!diff || selected.size === 0) return;
    const lines = [...selected].map((key) => {
      const [hunk, line] = key.split(":").map(Number);
      return { hunk, line };
    });
    clearSelection();
    await useRepo.getState().toggleLines(lines, diff.staged);
  };

  if (!selection) {
    return (
      <div className="diff-panel">
        <div className="diff-empty">{t("diff.selectFile")}</div>
      </div>
    );
  }

  if (conflicted) {
    return (
      <div className="diff-panel conflict-panel">
        <ConflictView />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="diff-panel">
        <div className="diff-empty">{t("common.loading")}</div>
      </div>
    );
  }

  if (!diff) {
    return (
      <div className="diff-panel">
        <div className="diff-empty">{t("diff.none")}</div>
      </div>
    );
  }

  return (
    <div className="diff-panel">
      <div className="diff-head">
        <span className="diff-path" title={diff.path}>
          {diff.path}
        </span>
        <span className={`tag ${diff.staged ? "tag-staged" : "tag-unstaged"}`}>
          {diff.staged ? t("diff.stagedTag") : t("diff.unstagedTag")}
        </span>
        {diff.additions > 0 && <span className="add-count">+{diff.additions}</span>}
        {diff.deletions > 0 && <span className="del-count">-{diff.deletions}</span>}

        <span className="spacer" />

        {selected.size > 0 && (
          <span className="line-actions">
            <span className="muted">{t("diff.selectedCount", { count: selected.size })}</span>
            <button className="btn btn-sm" onClick={clearSelection}>
              {t("diff.clear")}
            </button>
            <button className="btn btn-sm btn-primary" onClick={() => void applySelected()}>
              {diff.staged ? t("diff.unstageSelected") : t("diff.stageSelected")}
            </button>
          </span>
        )}
      </div>

      {diff.tooLarge ? (
        <div className="diff-empty">{t("diff.tooLarge")}</div>
      ) : diff.binary ? (
        <div className="diff-empty">{t("diff.binary")}</div>
      ) : diff.hunks.length === 0 ? (
        <div className="diff-empty">{t("diff.noHunks")}</div>
      ) : (
        <DiffBody
          diff={diff}
          selectable={!diff.untracked}
          selectedLines={selected}
          onLineClick={handleLineClick}
          hunkAction={
            diff.untracked
              ? undefined
              : {
                  label: diff.staged ? t("diff.unstageHunk") : t("diff.stageHunk"),
                  run: (hunk) =>
                    void useRepo.getState().toggleHunk(hunk.index, hunk.header, diff.staged),
                }
          }
        />
      )}
    </div>
  );
}
