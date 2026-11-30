import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useT } from "../lib/i18n";

interface ResizeOptions {
  /** localStorage 键：每块面板各记各的尺寸 */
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

/** 拖动期间锁定全局光标、禁止选中文字，否则会顺手选中列表内容。 */
function useGlobalDragCursor(dragging: boolean, horizontal: boolean): void {
  useEffect(() => {
    document.body.classList.toggle("resizing", dragging);
    document.body.classList.toggle("resizing-y", dragging && horizontal);
    return () => {
      document.body.classList.remove("resizing");
      document.body.classList.remove("resizing-y");
    };
  }, [dragging, horizontal]);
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

  useGlobalDragCursor(dragging, false);

  // 窗口变窄后按比例收一下，避免侧栏把内容区挤没。
  useEffect(() => {
    const onResize = () => {
      const next = clamp(widthRef.current);
      if (next !== widthRef.current) applyWidth(next);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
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

interface HeightOptions {
  storageKey: string;
  defaultHeight: number;
  minHeight: number;
  /** 动态上限，默认不限 */
  maxHeight?: () => number;
}

/** 面板高度：拖动上边缘改高、双击恢复默认。 */
export function useResizableHeight({
  storageKey,
  defaultHeight,
  minHeight,
  maxHeight = () => Number.POSITIVE_INFINITY,
}: HeightOptions): { height: number; handleProps: ResizeHandleProps } {
  const clamp = (value: number) => Math.min(maxHeight(), Math.max(minHeight, value));

  const [height, setHeight] = useState(() => {
    const stored = Number(localStorage.getItem(storageKey));
    // 首次渲染时拿不到容器高度，先只做下限约束，等窗口事件/拖动时再按上限收
    return Math.max(minHeight, stored > 0 ? stored : defaultHeight);
  });
  const [dragging, setDragging] = useState(false);
  const heightRef = useRef(height);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  const applyHeight = (next: number) => {
    heightRef.current = next;
    setHeight(next);
  };

  useGlobalDragCursor(dragging, true);

  useEffect(() => {
    const onResize = () => {
      const next = clamp(heightRef.current);
      if (next !== heightRef.current) applyHeight(next);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    localStorage.setItem(storageKey, String(heightRef.current));
  };

  return {
    height,
    handleProps: {
      onPointerDown: (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { startY: event.clientY, startHeight: heightRef.current };
        setDragging(true);
      },
      onPointerMove: (event) => {
        // 往上拖变高：面板贴底，所以位移取反
        const drag = dragRef.current;
        if (!drag) return;
        applyHeight(clamp(drag.startHeight - (event.clientY - drag.startY)));
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onDoubleClick: () => {
        applyHeight(clamp(defaultHeight));
        localStorage.setItem(storageKey, String(heightRef.current));
      },
    },
  };
}

interface SplitOptions {
  storageKey: string;
  defaultRatio: number;
  minRatio: number;
  maxRatio: number;
}

/**
 * 上下两块平分一个容器：只存「上块占多少比例」，
 * 容器高度变化（窗口缩放、左栏变宽）时比例保持不变。
 */
export function useVerticalSplit({
  storageKey,
  defaultRatio,
  minRatio,
  maxRatio,
}: SplitOptions): {
  topSize: number | null;
  containerRef: RefObject<HTMLDivElement | null>;
  handleProps: ResizeHandleProps;
} {
  const clamp = (value: number) => Math.min(maxRatio, Math.max(minRatio, value));

  const [ratio, setRatio] = useState(() => {
    const stored = Number(localStorage.getItem(storageKey));
    return clamp(stored > 0 ? stored : defaultRatio);
  });
  const [containerHeight, setContainerHeight] = useState(0);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const ratioRef = useRef(ratio);
  const dragRef = useRef<{ startY: number; startRatio: number } | null>(null);

  const applyRatio = (next: number) => {
    ratioRef.current = next;
    setRatio(next);
  };

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const measure = () => setContainerHeight(element.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useGlobalDragCursor(dragging, true);

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    localStorage.setItem(storageKey, String(ratioRef.current));
  };

  return {
    topSize: containerHeight > 0 ? Math.round(ratio * containerHeight) : null,
    containerRef,
    handleProps: {
      onPointerDown: (event) => {
        if (event.button !== 0 || containerHeight <= 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { startY: event.clientY, startRatio: ratioRef.current };
        setDragging(true);
      },
      onPointerMove: (event) => {
        const drag = dragRef.current;
        if (!drag || containerHeight <= 0) return;
        applyRatio(clamp(drag.startRatio + (event.clientY - drag.startY) / containerHeight));
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onDoubleClick: () => {
        applyRatio(clamp(defaultRatio));
        localStorage.setItem(storageKey, String(ratioRef.current));
      },
    },
  };
}

export function ResizeHandle({
  handleProps,
  label,
  orientation = "vertical",
  style,
}: {
  handleProps: ResizeHandleProps;
  label: string;
  orientation?: "vertical" | "horizontal";
  style?: CSSProperties;
}) {
  const horizontal = orientation === "horizontal";
  const t = useT();
  return (
    <div
      className={`resize-handle${horizontal ? " row" : ""}`}
      role="separator"
      aria-orientation={horizontal ? "horizontal" : "vertical"}
      aria-label={label}
      title={horizontal ? t("theme.dragHeight") : t("theme.dragWidth")}
      style={style}
      {...handleProps}
    />
  );
}
