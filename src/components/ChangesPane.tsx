import { useRef } from "react";
import { useT } from "../lib/i18n";
import { ChangeList } from "./ChangeList";
import { CommitPanel } from "./CommitPanel";
import { ResizeHandle, useResizableHeight, useResizableWidth } from "./ResizeHandle";

/** 改动页左栏：改动列表 + 提交信息，宽度一起拖动调整，提交信息高度单独可调。 */
export function ChangesPane() {
  const columnRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const { width, handleProps } = useResizableWidth({
    storageKey: "firefly.changeListWidth",
    defaultWidth: 300,
    minWidth: 240,
  });
  const { height, handleProps: panelHandleProps } = useResizableHeight({
    storageKey: "firefly.commitPanelHeight",
    defaultHeight: 168,
    minHeight: 120,
    // 最多占左栏高度的 60%，给改动列表留空间
    maxHeight: () => {
      const column = columnRef.current?.getBoundingClientRect().height ?? 0;
      return Math.max(240, Math.round(column * 0.6));
    },
  });

  return (
    <div className="side-column" style={{ width: `${width}px` }} ref={columnRef}>
      <ChangeList />

      <div className="commit-panel-wrap" style={{ height: `${height}px` }}>
        <ResizeHandle
          orientation="horizontal"
          label={t("commit.resizePanel")}
          handleProps={panelHandleProps}
          style={{ top: 0 }}
        />
        <CommitPanel />
      </div>

      <ResizeHandle handleProps={handleProps} label={t("commit.resizeWidth")} />
    </div>
  );
}
