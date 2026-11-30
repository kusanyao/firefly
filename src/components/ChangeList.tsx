import { useState, type CSSProperties } from "react";
import { Minus, Plus, Undo2 } from "lucide-react";
import { groupChanges, splitPath, statusBadge, type ChangeRow } from "../lib/changes";
import { useT } from "../lib/i18n";
import { useRepo, type Selection } from "../stores/repo";
import { ResizeHandle, useVerticalSplit } from "./ResizeHandle";

export function ChangeList() {
  const status = useRepo((s) => s.status);
  const selection = useRepo((s) => s.selection);
  const { unstaged, staged } = groupChanges(status);
  const [pendingDiscard, setPendingDiscard] = useState<ChangeRow | null>(null);
  const { topSize, containerRef, handleProps } = useVerticalSplit({
    storageKey: "firefly.changesSplit",
    defaultRatio: 0.5,
    minRatio: 0.12,
    maxRatio: 0.88,
  });
  const t = useT();

  const confirmDiscard = () => {
    const row = pendingDiscard;
    setPendingDiscard(null);
    if (row) void useRepo.getState().discardFile(row.entry.path);
  };

  return (
    <aside className="change-list" ref={containerRef}>
      <Section
        title={t("changes.unstaged")}
        rows={unstaged}
        allLabel={t("changes.stageAll")}
        selection={selection}
        onAll={() => void useRepo.getState().stageAll()}
        onDiscard={setPendingDiscard}
        style={topSize !== null ? { height: topSize, flex: "none" } : undefined}
      />

      {topSize !== null && (
        <ResizeHandle
          orientation="horizontal"
          label={t("changes.resizeSplit")}
          handleProps={handleProps}
          style={{ top: `${topSize}px` }}
        />
      )}

      <Section
        title={t("changes.staged")}
        rows={staged}
        allLabel={t("changes.unstageAll")}
        selection={selection}
        onAll={() => void useRepo.getState().unstageAll()}
        onDiscard={setPendingDiscard}
      />

      {pendingDiscard && (
        <div className="modal-backdrop" onMouseDown={() => setPendingDiscard(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title">
              {pendingDiscard.entry.untracked
                ? t("discard.title.untracked")
                : t("discard.title.tracked")}
            </div>
            <div className="modal-body">
              <div className="discard-path">{pendingDiscard.entry.path}</div>
              {pendingDiscard.entry.untracked
                ? t("discard.body.untracked")
                : `${t("discard.body.tracked")}${
                    pendingDiscard.entry.staged ? t("discard.body.keepsStaged") : ""
                  }`}
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setPendingDiscard(null)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-danger" onClick={confirmDiscard}>
                {pendingDiscard.entry.untracked
                  ? t("discard.confirm.untracked")
                  : t("discard.confirm.tracked")}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

interface SectionProps {
  title: string;
  rows: ChangeRow[];
  allLabel: string;
  selection: Selection | null;
  onAll: () => void;
  onDiscard: (row: ChangeRow) => void;
  style?: CSSProperties;
}

function Section({ title, rows, allLabel, selection, onAll, onDiscard, style }: SectionProps) {
  const t = useT();
  return (
    <section className="section" style={style}>
      <div className="section-head">
        <span>
          {title} <span className="muted">({rows.length})</span>
        </span>
        {rows.length > 0 && (
          <button className="link-btn" onClick={onAll}>
            {allLabel}
          </button>
        )}
      </div>
      <div className="section-body">
        {rows.length === 0 && <div className="section-empty">{t("changes.none")}</div>}
        {rows.map((row) => (
          <Row
            key={`${row.entry.path}-${row.staged}`}
            row={row}
            selection={selection}
            onDiscard={onDiscard}
          />
        ))}
      </div>
    </section>
  );
}

interface RowProps {
  row: ChangeRow;
  selection: Selection | null;
  onDiscard: (row: ChangeRow) => void;
}

function Row({ row, selection, onDiscard }: RowProps) {
  const t = useT();
  const selected = selection?.path === row.entry.path && selection.staged === row.staged;
  const badge = statusBadge(row);
  const badgeClass =
    badge === "?" ? "untracked" : badge === "!" ? "conflict" : badge.trim().toLowerCase();
  const { dir, name } = splitPath(row.entry.path);

  const select = () => void useRepo.getState().select(row.entry.path, row.staged);
  const toggle = async () => {
    if (row.staged) {
      await useRepo.getState().unstageFile(row.entry.path);
    } else {
      await useRepo.getState().stageFile(row.entry.path);
    }
  };

  return (
    <div
      className={`change-row${selected ? " selected" : ""}`}
      onClick={select}
      onDoubleClick={() => void toggle()}
      title={row.entry.origPath ? `${row.entry.origPath} → ${row.entry.path}` : row.entry.path}
    >
      <span className={`badge badge-${badgeClass}`}>{badge}</span>
      <span className="row-path">
        <span className="dir">{dir}</span>
        <span className="name">{name}</span>
      </span>
      <button
        className="row-action"
        title={row.staged ? t("changes.unstage") : t("changes.stage")}
        onClick={(event) => {
          event.stopPropagation();
          void toggle();
        }}
      >
        {row.staged ? <Minus size={13} /> : <Plus size={13} />}
      </button>
      {!row.staged && !row.entry.conflicted && (
        <button
          className="row-action discard"
          title={row.entry.untracked ? t("changes.deleteUntracked") : t("changes.discard")}
          onClick={(event) => {
            event.stopPropagation();
            onDiscard(row);
          }}
        >
          <Undo2 size={13} />
        </button>
      )}
    </div>
  );
}
