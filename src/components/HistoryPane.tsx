import { useT } from "../lib/i18n";
import { CommitList } from "./CommitList";
import { HistoryActions } from "./HistoryActions";
import { ResizeHandle, useResizableWidth } from "./ResizeHandle";

/** 历史页左栏：提交列表 + 遴选/重置操作条，宽度一起拖动调整。 */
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
      <HistoryActions />
      <ResizeHandle handleProps={handleProps} label={t("history.resizeWidth")} />
    </div>
  );
}
