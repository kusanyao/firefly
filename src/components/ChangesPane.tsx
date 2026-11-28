import { ChangeList } from "./ChangeList";
import { CommitPanel } from "./CommitPanel";
import { ResizeHandle, useResizableWidth } from "./ResizeHandle";

/** 改动页左栏：改动列表 + 提交信息，宽度一起拖动调整。 */
export function ChangesPane() {
  const { width, handleProps } = useResizableWidth({
    storageKey: "firefly.changeListWidth",
    defaultWidth: 300,
    minWidth: 240,
  });

  return (
    <div className="side-column" style={{ width: `${width}px` }}>
      <ChangeList />
      <CommitPanel />
      <ResizeHandle handleProps={handleProps} label="调整改动列表宽度" />
    </div>
  );
}
