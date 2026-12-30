import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type LightboxImage = {
  url: string;
  alt?: string;
  color?: string | null;
  lqip?: string | null;
};

const MIN_SCALE = 1;
const MAX_SCALE = 8;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function Lightbox({
  images,
  index,
  onClose,
  onMove,
  theme = "default",
}: {
  images: LightboxImage[];
  index: number;
  onClose: () => void;
  onMove?: (next: number) => void;
  theme?: "default" | "cyber";
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialIndexRef = useRef(index);
  const touchStart = useRef<{ x: number; y: number; t: number } | null>(null);
  const touchPan = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchRef = useRef<{
    dist: number;
    cx: number;
    cy: number;
    scale: number;
    x: number;
    y: number;
  } | null>(null);
  const swiped = useRef(false);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const [swipeX, setSwipeX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  useEffect(() => {
    setView({ scale: 1, x: 0, y: 0 });
    setSwipeX(0);
    dragRef.current = null;
    touchPan.current = null;
    touchStart.current = null;
    pinchRef.current = null;
    setDragging(false);
  }, [index]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (!onMove) return;
      if (event.key === "ArrowLeft" && index > 0) onMove(index - 1);
      if (event.key === "ArrowRight" && index < images.length - 1) onMove(index + 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [images.length, index, onClose, onMove]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const cx = event.clientX - window.innerWidth / 2;
      const cy = event.clientY - window.innerHeight / 2;
      const factor = Math.exp(-event.deltaY * 0.0015);
      setView((previous) => {
        const scale = clamp(previous.scale * factor, MIN_SCALE, MAX_SCALE);
        if (scale === previous.scale) return previous;
        if (scale === MIN_SCALE) return { scale: 1, x: 0, y: 0 };
        const ratio = scale / previous.scale;
        return {
          scale,
          x: cx - (cx - previous.x) * ratio,
          y: cy - (cy - previous.y) * ratio,
        };
      });
    }
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const image = images[index];
  if (!image) return null;
  if (typeof document === "undefined") return null;

  function onTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    if (event.touches.length >= 2) {
      const first = event.touches[0];
      const second = event.touches[1];
      if (!first || !second) return;
      const dist = Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY,
      ) || 1;
      pinchRef.current = {
        dist,
        cx: (first.clientX + second.clientX) / 2 - window.innerWidth / 2,
        cy: (first.clientY + second.clientY) / 2 - window.innerHeight / 2,
        scale: view.scale,
        x: view.x,
        y: view.y,
      };
      touchPan.current = null;
      touchStart.current = null;
      setSwipeX(0);
      setDragging(false);
      return;
    }
    const touch = event.touches[0];
    if (!touch) return;
    swiped.current = false;
    if (pinchRef.current) return;
    if (view.scale > MIN_SCALE) {
      touchPan.current = { x: touch.clientX, y: touch.clientY, ox: view.x, oy: view.y };
      touchStart.current = null;
      return;
    }
    touchStart.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
    touchPan.current = null;
  }

  function onTouchMove(event: React.TouchEvent<HTMLDivElement>) {
    if (event.touches.length >= 2) {
      const pinch = pinchRef.current;
      const first = event.touches[0];
      const second = event.touches[1];
      if (!pinch || !first || !second) return;
      const dist = Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY,
      ) || 1;
      const scale = clamp(pinch.scale * (dist / pinch.dist), MIN_SCALE, MAX_SCALE);
      if (scale <= MIN_SCALE) {
        setView({ scale: 1, x: 0, y: 0 });
        return;
      }
      const cx = (first.clientX + second.clientX) / 2 - window.innerWidth / 2;
      const cy = (first.clientY + second.clientY) / 2 - window.innerHeight / 2;
      const ratio = scale / pinch.scale;
      setView({
        scale,
        x: cx - (pinch.cx - pinch.x) * ratio,
        y: cy - (pinch.cy - pinch.y) * ratio,
      });
      return;
    }
    if (pinchRef.current) return;
    const touch = event.touches[0];
    if (!touch) return;
    const pan = touchPan.current;
    if (pan) {
      setView((previous) => ({
        ...previous,
        x: pan.ox + touch.clientX - pan.x,
        y: pan.oy + touch.clientY - pan.y,
      }));
      return;
    }
    const start = touchStart.current;
    if (!start) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < Math.abs(dy)) return;
    const atStart = dx > 0 && index === 0;
    const atEnd = dx < 0 && index === images.length - 1;
    setSwipeX(atStart || atEnd ? dx * 0.25 : dx);
  }

  function onTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    if (event.touches.length >= 2) return;
    if (pinchRef.current) {
      pinchRef.current = null;
      if (event.touches.length === 1 && view.scale > MIN_SCALE) {
        const touch = event.touches[0];
        if (touch) {
          touchPan.current = {
            x: touch.clientX,
            y: touch.clientY,
            ox: view.x,
            oy: view.y,
          };
        }
      }
      swiped.current = true;
      window.setTimeout(() => {
        swiped.current = false;
      }, 350);
      return;
    }
    if (touchPan.current) {
      touchPan.current = null;
      return;
    }
    const start = touchStart.current;
    touchStart.current = null;
    setSwipeX(0);
    if (!start || !onMove) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const elapsed = Math.max(1, Date.now() - start.t);
    const velocity = Math.abs(dx) / elapsed;
    if (Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (Math.abs(dx) < 40 && !(Math.abs(dx) >= 24 && velocity > 0.45)) return;
    swiped.current = true;
    window.setTimeout(() => {
      swiped.current = false;
    }, 350);
    if (dx > 0 && index > 0) {
      onMove(index - 1);
    } else if (dx < 0 && index < images.length - 1) {
      onMove(index + 1);
    }
  }

  function onImagePointerDown(event: React.PointerEvent<HTMLImageElement>) {
    if (event.pointerType === "touch") return;
    if (view.scale <= MIN_SCALE) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      ox: view.x,
      oy: view.y,
    };
    setDragging(true);
  }

  function onImagePointerMove(event: React.PointerEvent<HTMLImageElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setView((previous) => ({
      ...previous,
      x: drag.ox + event.clientX - drag.x,
      y: drag.oy + event.clientY - drag.y,
    }));
  }

  function stopDragging(event: React.PointerEvent<HTMLImageElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 指针已释放时忽略
    }
  }

  function onImageDoubleClick(event: React.MouseEvent<HTMLImageElement>) {
    event.stopPropagation();
    if (view.scale > MIN_SCALE) {
      setView({ scale: 1, x: 0, y: 0 });
      return;
    }
    const cx = event.clientX - window.innerWidth / 2;
    const cy = event.clientY - window.innerHeight / 2;
    setView({ scale: 2, x: -cx, y: -cy });
  }

  const content = (
    <div
      ref={dialogRef}
      className={`lightbox${theme === "cyber" ? " cyber-lightbox" : ""}${
        view.scale > MIN_SCALE ? " is-zoomed" : ""
      }${dragging ? " is-dragging" : ""}`}
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (swiped.current) {
          swiped.current = false;
          return;
        }
        onClose();
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <button
        className="lightbox-close"
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        aria-label="关闭"
      >
        ×
      </button>
      {onMove && images.length > 1 ? (
        <button
          className="lightbox-nav prev"
          type="button"
          disabled={index === 0}
          aria-label="上一张"
          onClick={(event) => {
            event.stopPropagation();
            onMove(index - 1);
          }}
        >
          ‹
        </button>
      ) : null}
      {loadedUrl === null &&
      index === initialIndexRef.current &&
      (image.lqip || image.color) ? (
        <div
          className="lightbox-placeholder"
          aria-hidden="true"
          style={{
            backgroundColor: image.color || undefined,
            backgroundImage: image.lqip ? `url("${image.lqip}")` : undefined,
          }}
        />
      ) : null}
      <img
        src={image.url}
        alt={image.alt ?? ""}
        className={`lightbox-image${loadedUrl === image.url ? " is-loaded" : ""}`}
        draggable={false}
        style={{
          transform: `translate3d(${view.x + swipeX}px, ${view.y}px, 0) scale(${view.scale})`,
        }}
        onLoad={() => setLoadedUrl(image.url)}
        onError={() => setLoadedUrl(image.url)}
        onPointerDown={onImagePointerDown}
        onPointerMove={onImagePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onDoubleClick={onImageDoubleClick}
        onClick={(event) => event.stopPropagation()}
      />
      {onMove && images.length > 1 ? (
        <button
          className="lightbox-nav next"
          type="button"
          disabled={index === images.length - 1}
          aria-label="下一张"
          onClick={(event) => {
            event.stopPropagation();
            onMove(index + 1);
          }}
        >
          ›
        </button>
      ) : null}
      {images.length > 1 ? (
        <p className="lightbox-count">
          {index + 1} / {images.length}
        </p>
      ) : null}
      <p className="lightbox-hint">滚轮/双指缩放 · 拖拽平移 · 左右滑动切换 · 点击空白关闭</p>
    </div>
  );

  return createPortal(content, document.body);
}
