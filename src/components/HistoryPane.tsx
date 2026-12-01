import { useT } from "../lib/i18n";
import { CommitList } from "./CommitList";
import { ResizeHandle, useResizableWidth } from "./ResizeHandle";

/** 历史页左栏：提交列表，宽度可拖动调整（遴选 / 重置在提交上右键）。 */
export function HistoryPane() {
  const { width, handleProps } = useResizableWidth({
    storageKey: "firefly.commitListWidth",
    defaultWidth: 340,
    minWidth: 260,
  });
  const t = useT();

  return (
    <div className="side-column" style={{ width: `${width}px` }}>
      <CommitList />
      <ResizeHandle handleProps={handleProps} label={t("history.resizeWidth")} />
    </div>
  );
}
