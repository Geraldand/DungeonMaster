// File: src/characterSheet/ImageCropper.tsx
import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Cross2Icon,
  ResetIcon,
  ZoomInIcon,
  ZoomOutIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@radix-ui/react-icons";

export interface ImageCrop {
  x: number;
  y: number;
  scale: number;
}

export const DEFAULT_IMAGE_CROP: ImageCrop = {
  x: 50,
  y: 50,
  scale: 1
};

// Compress uploaded local image file into a lightweight DataURL that safely fits under OBR's 16KB per-key limit
export function compressImageFile(
  file: File,
  maxDim = 480,
  quality = 0.78,
  maxBytes = 10500
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }

        const renderAt = (targetW: number, targetH: number, q: number): string => {
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(32, Math.round(targetW));
          canvas.height = Math.max(32, Math.round(targetH));
          const ctx = canvas.getContext("2d");
          if (!ctx) return (ev.target?.result as string) || "";
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const webp = canvas.toDataURL("image/webp", q);
          return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", q);
        };

        let curW = w;
        let curH = h;
        let curQ = quality;
        let result = renderAt(curW, curH, curQ);

        // Iteratively lower quality and dimensions until the DataURL fits under maxBytes
        for (let attempt = 0; attempt < 10 && result.length > maxBytes; attempt++) {
          if (curQ > 0.35) {
            curQ = Math.max(0.3, Number((curQ - 0.14).toFixed(2)));
          } else {
            curW = Math.max(96, Math.round(curW * 0.76));
            curH = Math.max(96, Math.round(curH * 0.76));
          }
          result = renderAt(curW, curH, curQ);
        }

        resolve(result);
      };
      img.onerror = reject;
      img.src = ev.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Render cropped or contained image according to focal coordinates and scale
export function CroppedImage({
  src,
  alt = "",
  crop,
  objectFit = "cover",
  containerClassName = "",
  imgClassName = "",
  onClick,
  title
}: {
  src: string;
  alt?: string;
  crop?: ImageCrop;
  objectFit?: "cover" | "contain";
  containerClassName?: string;
  imgClassName?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  title?: string;
}) {
  const safeCrop = crop || DEFAULT_IMAGE_CROP;
  const x = typeof safeCrop.x === "number" ? safeCrop.x : 50;
  const y = typeof safeCrop.y === "number" ? safeCrop.y : 50;
  const scale = typeof safeCrop.scale === "number" && safeCrop.scale >= 1 ? safeCrop.scale : 1;
  const isContain = objectFit === "contain";

  return (
    <div
      onClick={onClick}
      title={title}
      className={`overflow-hidden relative ${onClick ? "cursor-zoom-in" : ""} ${containerClassName}`}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        style={
          isContain
            ? undefined
            : {
                objectPosition: `${x}% ${y}%`,
                transform: `scale(${scale})`,
                transformOrigin: `${x}% ${y}%`
              }
        }
        className={`w-full h-full ${isContain ? "object-contain" : "object-cover"} select-none ${
          onClick ? "transition-transform duration-200 hover:brightness-110" : ""
        } ${imgClassName}`}
      />
    </div>
  );
}

export type AdaptiveImageLayout = "auto" | "icon" | "banner";

const imageAspectCache = new Map<string, number>();

/** Detects whether an item image is a 1:1 icon (ratio 0.78–1.28) or wider/taller artwork */
export function useResolvedItemImageMode(
  src?: string,
  layout: AdaptiveImageLayout = "auto"
): "icon" | "banner" {
  const [ratio, setRatio] = useState<number | null>(() =>
    src ? imageAspectCache.get(src) ?? null : null
  );

  useEffect(() => {
    if (!src || layout !== "auto") return;
    const cached = imageAspectCache.get(src);
    if (cached !== undefined) {
      setRatio(cached);
      return;
    }
    let cancelled = false;
    const probe = new window.Image();
    probe.onload = () => {
      if (cancelled) return;
      const w = probe.naturalWidth || 1;
      const h = probe.naturalHeight || 1;
      const r = w / h;
      imageAspectCache.set(src, r);
      setRatio(r);
    };
    probe.onerror = () => {
      if (!cancelled) setRatio(1);
    };
    probe.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, layout]);

  if (layout === "icon") return "icon";
  if (layout === "banner") return "banner";
  if (ratio === null) return "icon";
  return ratio >= 0.78 && ratio <= 1.28 ? "icon" : "banner";
}

/**
 * Adaptive detail header for items, spells, and actions:
 * - 1:1 icon artwork renders on the left next to title & tags (RPG item panel style)
 * - Non-square / wide / tall artwork renders full uncropped above (object-contain)
 */
export function AdaptiveItemDetailHeader({
  src,
  alt,
  layout = "auto",
  titleNode,
  metaNode,
  rightAction,
  onImageClick,
  iconSizeClass = "w-20 h-20"
}: {
  src?: string;
  alt: string;
  layout?: AdaptiveImageLayout;
  titleNode: React.ReactNode;
  metaNode?: React.ReactNode;
  rightAction?: React.ReactNode;
  onImageClick?: () => void;
  iconSizeClass?: string;
}) {
  const mode = useResolvedItemImageMode(src, layout);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (!src || imgFailed) {
    return (
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          {titleNode}
          {metaNode}
        </div>
        {rightAction && <div className="shrink-0">{rightAction}</div>}
      </div>
    );
  }

  if (mode === "icon") {
    return (
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          onClick={onImageClick}
          title="點擊檢視完整圖片"
          className={`${iconSizeClass} shrink-0 flex items-center justify-center rounded-xl transition-transform duration-150 ${
            onImageClick ? "cursor-zoom-in hover:scale-[1.04]" : ""
          }`}
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)] select-none"
          />
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-1.5 pt-0.5">
          {titleNode}
          {metaNode}
        </div>
        {rightAction && <div className="shrink-0">{rightAction}</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="relative">
        <div
          onClick={onImageClick}
          title="點擊檢視完整圖片"
          className={`w-full max-h-60 rounded-2xl flex items-center justify-center overflow-hidden bg-black/20 p-1.5 ${
            onImageClick ? "cursor-zoom-in group" : ""
          }`}
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            onError={() => setImgFailed(true)}
            className="max-w-full max-h-56 w-auto h-auto object-contain rounded-xl transition-transform duration-200 group-hover:scale-[1.01] select-none"
          />
        </div>
        {rightAction && (
          <div className="absolute top-2 right-2 z-10">{rightAction}</div>
        )}
      </div>
      <div className="flex flex-col gap-1.5 min-w-0">
        {titleNode}
        {metaNode}
      </div>
    </div>
  );
}

// Full-artwork lightbox overlay with GPU-accelerated zoom/pan and strict close-button exit
export function LightboxOverlay({
  src,
  images,
  open,
  initialIndex = 0,
  title,
  description,
  headerActions,
  customBody,
  onClose
}: {
  src: string | null;
  images?: string[];
  open?: boolean;
  initialIndex?: number;
  title?: string;
  description?: string;
  headerActions?: React.ReactNode;
  customBody?: React.ReactNode;
  onClose: () => void;
}) {
  const gallery = useMemo(() => {
    if (images && images.length > 0) {
      const cleaned = images.map(u => (u || "").trim()).filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
    return src ? [src] : [];
  }, [images, src]);

  const hasCustomBody = Boolean(customBody);
  const isVisible =
    open !== undefined
      ? open && (gallery.length > 0 || hasCustomBody)
      : Boolean(src && gallery.length > 0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [hideLoreBox, setHideLoreBox] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const zoomLabelRef = useRef<HTMLSpanElement | null>(null);
  const zoomRef = useRef(1);
  const isZoomedRef = useRef(false);
  const offsetRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const panStartRef = useRef<{ clientX: number; clientY: number; startX: number; startY: number } | null>(null);

  const safeIndex = Math.min(activeIndex, Math.max(0, gallery.length - 1));
  const activeSrc = gallery[safeIndex] || "";

  const scheduleTransform = () => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      if (imgRef.current) {
        const { x, y } = offsetRef.current;
        imgRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoomRef.current})`;
      }
      if (zoomLabelRef.current) {
        zoomLabelRef.current.textContent = `${Math.round(zoomRef.current * 100)}%`;
      }
    });
  };

  const applyZoomImmediate = (nextRaw: number) => {
    const next = Math.max(0.5, Math.min(4, Number(nextRaw.toFixed(2))));
    zoomRef.current = next;
    if (next <= 1) {
      offsetRef.current = { x: 0, y: 0 };
    }
    const nextZoomed = next > 1;
    if (nextZoomed !== isZoomedRef.current) {
      isZoomedRef.current = nextZoomed;
      setIsZoomed(nextZoomed);
    }
    scheduleTransform();
  };

  useEffect(() => {
    if (isVisible) {
      const clampedInit = Math.max(0, Math.min(initialIndex, Math.max(0, gallery.length - 1)));
      setActiveIndex(clampedInit);
      setHideLoreBox(false);
    }
  }, [isVisible, initialIndex, gallery.length]);

  useEffect(() => {
    zoomRef.current = 1;
    offsetRef.current = { x: 0, y: 0 };
    isZoomedRef.current = false;
    setIsZoomed(false);
    setIsPanning(false);
    panStartRef.current = null;
    scheduleTransform();
  }, [activeSrc]);

  // Preload all gallery images for instant switching
  useEffect(() => {
    if (!isVisible || gallery.length <= 1) return;
    gallery.forEach((url) => {
      const preload = new window.Image();
      preload.src = url;
    });
  }, [isVisible, gallery]);

  // Attach native non-passive wheel listener for smooth zoom without React re-renders
  useEffect(() => {
    if (!isVisible || hasCustomBody) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      applyZoomImmediate(zoomRef.current * factor);
    };

    stageEl.addEventListener("wheel", handleNativeWheel, { passive: false });
    return () => {
      stageEl.removeEventListener("wheel", handleNativeWheel);
    };
  }, [isVisible, hasCustomBody, activeSrc]);

  // Keyboard arrow navigation for multi-image galleries only
  useEffect(() => {
    if (!isVisible || hasCustomBody || gallery.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIndex(prev => (prev - 1 + gallery.length) % gallery.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIndex(prev => (prev + 1) % gallery.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVisible, hasCustomBody, gallery.length]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  if (!isVisible || (!activeSrc && !hasCustomBody)) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomRef.current <= 1) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    panStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: offsetRef.current.x,
      startY: offsetRef.current.y
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.clientX;
    const dy = e.clientY - panStartRef.current.clientY;
    offsetRef.current = {
      x: panStartRef.current.startX + dx,
      y: panStartRef.current.startY + dy
    };
    scheduleTransform();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStartRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    panStartRef.current = null;
    setIsPanning(false);
  };

  const trimmedDescription = (description || "").trim();

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[500] flex flex-col bg-[#0c0e16]/95 select-none"
    >
      {/* Top control bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-black/75 border-b border-white/10 text-white shrink-0 z-30 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-black text-sm sm:text-base truncate">
            {title || "檢視完整圖片"}
          </span>
          {!hasCustomBody && gallery.length > 1 && (
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-mono font-bold text-[#bb99ff] shrink-0">
              {safeIndex + 1} / {gallery.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {headerActions}
          {!hasCustomBody && trimmedDescription && (
            <button
              type="button"
              onClick={() => setHideLoreBox(prev => !prev)}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-gray-200 outline-none mr-0.5"
            >
              {hideLoreBox ? "顯示文字" : "隱藏文字"}
            </button>
          )}
          {!hasCustomBody && (
            <>
              <button
                type="button"
                onClick={() => applyZoomImmediate(zoomRef.current - 0.25)}
                title="縮小"
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 outline-none"
              >
                <ZoomOutIcon className="size-4" />
              </button>
              <span
                ref={zoomLabelRef}
                className="text-xs font-mono font-bold w-11 text-center text-gray-300"
              >
                {Math.round(zoomRef.current * 100)}%
              </span>
              <button
                type="button"
                onClick={() => applyZoomImmediate(zoomRef.current + 0.25)}
                title="放大"
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 outline-none"
              >
                <ZoomInIcon className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => applyZoomImmediate(1)}
                title="重置比例"
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 outline-none"
              >
                <ResetIcon className="size-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            title="關閉檢視"
            className="p-1.5 ml-0.5 rounded-full bg-white/15 hover:bg-rose-500/80 text-white transition-colors outline-none"
          >
            <Cross2Icon className="size-4" />
          </button>
        </div>
      </div>

      {/* Main stage: either full-page DM editor or full-bleed artwork with visual-novel lore overlay */}
      {hasCustomBody ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {customBody}
        </div>
      ) : (
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden touch-none ${
            isZoomed ? (isPanning ? "cursor-grabbing" : "cursor-grab") : "cursor-default"
          }`}
        >
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(prev => (prev - 1 + gallery.length) % gallery.length);
                }}
                title="上一張"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/65 hover:bg-[#bb99ff] hover:text-slate-950 text-white border border-white/15 transition-colors outline-none"
              >
                <ChevronLeftIcon className="size-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(prev => (prev + 1) % gallery.length);
                }}
                title="下一張"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/65 hover:bg-[#bb99ff] hover:text-slate-950 text-white border border-white/15 transition-colors outline-none"
              >
                <ChevronRightIcon className="size-5" />
              </button>
            </>
          )}

          <img
            ref={imgRef}
            src={activeSrc}
            alt={title || "完整美術圖"}
            draggable={false}
            decoding="async"
            style={{
              transform: `translate3d(${offsetRef.current.x}px, ${offsetRef.current.y}px, 0) scale(${zoomRef.current})`,
              willChange: "transform",
              backfaceVisibility: "hidden"
            }}
            className="max-w-full max-h-full object-contain rounded-xl"
          />

          {/* Visual-novel style translucent dark gradient backdrop for readable lore text */}
          {trimmedDescription && !hideLoreBox && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
              style={{
                background:
                  "linear-gradient(to top, rgba(6,8,15,0.92) 0%, rgba(6,8,15,0.74) 64%, rgba(6,8,15,0.34) 85%, rgba(6,8,15,0) 100%)"
              }}
              className="absolute bottom-0 inset-x-0 z-20 pt-14 pb-4 px-5"
            >
              <div className="max-w-[720px] mx-auto h-[112px] overflow-y-auto editor-scrollbar pr-1.5 text-[14px] leading-relaxed text-gray-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere] select-text drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {trimmedDescription}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// Interactive cropper for adjusting focal point and zoom
export function ImageCropper({
  src,
  crop,
  onChange,
  aspectClassName = "h-40"
}: {
  src: string;
  crop?: ImageCrop;
  onChange: (nextCrop: ImageCrop) => void;
  aspectClassName?: string;
}) {
  const currentCrop: ImageCrop = {
    x: crop?.x ?? 50,
    y: crop?.y ?? 50,
    scale: crop?.scale ?? 1
  };

  const frameRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: currentCrop.x,
      startY: currentCrop.y
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    const sensitivity = 100 / Math.max(1, currentCrop.scale * 0.75);

    const nextX = clamp(
      Number((dragStartRef.current.startX - (dx / rect.width) * sensitivity).toFixed(1)),
      0,
      100
    );
    const nextY = clamp(
      Number((dragStartRef.current.startY - (dy / rect.height) * sensitivity).toFixed(1)),
      0,
      100
    );

    onChange({
      ...currentCrop,
      x: nextX,
      y: nextY
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    const nextScale = clamp(Number((currentCrop.scale + delta).toFixed(2)), 1, 3);
    onChange({
      ...currentCrop,
      scale: nextScale
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={frameRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className={`w-full ${aspectClassName} rounded-xl overflow-hidden bg-black/40 border border-mirage-300 dark:border-mirage-800 relative select-none touch-none ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <img
          src={src}
          alt="預覽框"
          draggable={false}
          style={{
            objectPosition: `${currentCrop.x}% ${currentCrop.y}%`,
            transform: `scale(${currentCrop.scale})`,
            transformOrigin: `${currentCrop.x}% ${currentCrop.y}%`
          }}
          className="w-full h-full object-cover pointer-events-none"
        />

        <div className="absolute inset-0 pointer-events-none border border-white/15 rounded-xl">
          <div className="w-full h-full grid grid-cols-3 grid-rows-3">
            <div className="border-r border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-b border-white/10" />
            <div className="border-r border-white/10" />
            <div className="border-r border-white/10" />
            <div />
          </div>
        </div>

        <div className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-bold text-gray-200 pointer-events-none">
          拖曳調整焦點
        </div>
      </div>

      <div className="flex items-center gap-2.5 bg-mirage-100 dark:bg-mirage-900 px-3 py-1.5 rounded-xl border border-mirage-200 dark:border-mirage-800">
        <ZoomInIcon className="size-3.5 text-mirage-500 shrink-0" />
        <input
          type="range"
          min="1"
          max="3"
          step="0.05"
          value={currentCrop.scale}
          onChange={(e) =>
            onChange({
              ...currentCrop,
              scale: parseFloat(e.target.value)
            })
          }
          className="flex-1 accent-[#bb99ff] cursor-pointer h-1.5 bg-mirage-300 dark:bg-mirage-800 rounded-lg"
        />
        <span className="text-[11px] font-mono font-bold text-mirage-600 dark:text-mirage-300 w-10 text-right shrink-0">
          {Math.round(currentCrop.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_IMAGE_CROP })}
          title="重置位置與縮放"
          className="p-1 text-mirage-500 hover:text-mirage-900 dark:hover:text-white outline-none transition-colors shrink-0"
        >
          <ResetIcon className="size-3.5" />
        </button>
      </div>
    </div>
  );
}