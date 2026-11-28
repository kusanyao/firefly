import { useEffect, useRef, useState } from "react";

interface ResizeOptions {
  /** localStorage 键：两个列表各记各的宽度 */
  storageKey: string;
  defaultWidth: number;
  minWidth: number;
  /** 动态上限，默认取 min(760, 窗口宽度 × 60%) */
  maxWidth?: () => number;
}

export interface ResizeHandleProps {
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => void;
  onDoubleClick: () => void;
}

export interface ResizableWidth {
  width: number;
  handleProps: ResizeHandleProps;
}

function defaultMaxWidth(): number {
  return Math.min(760, Math.round(window.innerWidth * 0.6));
}

/** 侧栏宽度：拖动右边缘改宽、双击恢复默认，宽度持久化到 localStorage。 */
export function useResizableWidth({
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth = defaultMaxWidth,
}: ResizeOptions): ResizableWidth {
  const clamp = (value: number) => Math.min(maxWidth(), Math.max(minWidth, value));

  const [width, setWidth] = useState(() => {
    const stored = Number(localStorage.getItem(storageKey));
    return clamp(stored > 0 ? stored : defaultWidth);
  });
  const [dragging, setDragging] = useState(false);
  const widthRef = useRef(width);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const applyWidth = (next: number) => {
    widthRef.current = next;
    setWidth(next);
  };

  // 拖动时锁定全局光标和选中态，否则会拖着拖着选中列表里的文字。
  useEffect(() => {
    document.body.classList.toggle("resizing", dragging);
    return () => document.body.classList.remove("resizing");
  }, [dragging]);

  // 窗口变窄后按比例收一下，避免侧栏把内容区挤没。
  useEffect(() => {
    const onResize = () => {
      const next = clamp(widthRef.current);
      if (next !== widthRef.current) applyWidth(next);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // clamp 依赖 props，重新绑定没有必要，window resize 时再取最新值即可
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    localStorage.setItem(storageKey, String(widthRef.current));
  };

  return {
    width,
    handleProps: {
      onPointerDown: (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { startX: event.clientX, startWidth: widthRef.current };
        setDragging(true);
      },
      onPointerMove: (event) => {
        const drag = dragRef.current;
        if (!drag) return;
        applyWidth(clamp(drag.startWidth + event.clientX - drag.startX));
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onDoubleClick: () => {
        applyWidth(clamp(defaultWidth));
        localStorage.setItem(storageKey, String(widthRef.current));
      },
    },
  };
}

export function ResizeHandle({
  handleProps,
  label,
}: {
  handleProps: ResizeHandleProps;
  label: string;
}) {
  return (
    <div
      className="resize-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title="拖动调整宽度，双击恢复默认"
      {...handleProps}
    />
  );
}
