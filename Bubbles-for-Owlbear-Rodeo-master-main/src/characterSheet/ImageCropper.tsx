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
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL("image/jpeg", q);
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

// Render cropped image according to focal coordinates and scale
export function CroppedImage({
  src,
  alt = "",
  crop,
  containerClassName = "",
  imgClassName = "",
  onClick,
  title
}: {
  src: string;
  alt?: string;
  crop?: ImageCrop;
  containerClassName?: string;
  imgClassName?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  title?: string;
}) {
  const safeCrop = crop || DEFAULT_IMAGE_CROP;
  const x = typeof safeCrop.x === "number" ? safeCrop.x : 50;
  const y = typeof safeCrop.y === "number" ? safeCrop.y : 50;
  const scale = typeof safeCrop.scale === "number" && safeCrop.scale >= 1 ? safeCrop.scale : 1;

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
        style={{
          objectPosition: `${x}% ${y}%`,
          transform: `scale(${scale})`,
          transformOrigin: `${x}% ${y}%`
        }}
        className={`w-full h-full object-cover select-none ${
          onClick ? "transition-transform duration-200 hover:brightness-110" : ""
        } ${imgClassName}`}
      />
    </div>
  );
}

// Full-artwork lightbox overlay supporting multi-image gallery browsing, zoom/pan, and lore description
export function LightboxOverlay({
  src,
  images,
  open,
  initialIndex = 0,
  title,
  description,
  headerActions,
  footerExtra,
  onClose
}: {
  src: string | null;
  images?: string[];
  open?: boolean;
  initialIndex?: number;
  title?: string;
  description?: string;
  headerActions?: React.ReactNode;
  footerExtra?: React.ReactNode;
  onClose: () => void;
}) {
  const gallery = useMemo(() => {
    if (images && images.length > 0) {
      const cleaned = images.map(u => (u || "").trim()).filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
    return src ? [src] : [];
  }, [images, src]);

  const isVisible = open !== undefined ? open && gallery.length > 0 : Boolean(src && gallery.length > 0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const offsetRef = useRef({ x: 0, y: 0 });
  const panStartRef = useRef<{ clientX: number; clientY: number; startX: number; startY: number } | null>(null);
  const hasDraggedRef = useRef(false);

  const safeIndex = Math.min(activeIndex, Math.max(0, gallery.length - 1));
  const activeSrc = gallery[safeIndex] || "";

  useEffect(() => {
    if (isVisible) {
      const clampedInit = Math.max(0, Math.min(initialIndex, Math.max(0, gallery.length - 1)));
      setActiveIndex(clampedInit);
    }
  }, [isVisible, initialIndex, gallery.length]);

  useEffect(() => {
    setZoom(1);
    offsetRef.current = { x: 0, y: 0 };
    setOffset({ x: 0, y: 0 });
    hasDraggedRef.current = false;
  }, [activeSrc]);

  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (gallery.length > 1) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setActiveIndex(prev => (prev - 1 + gallery.length) % gallery.length);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          setActiveIndex(prev => (prev + 1) % gallery.length);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVisible, gallery.length, onClose]);

  if (!isVisible || !activeSrc) return null;

  const clampZoom = (val: number) => Math.max(0.5, Math.min(4, Number(val.toFixed(2))));

  const applyZoom = (updater: (prev: number) => number) => {
    setZoom(prev => {
      const next = updater(prev);
      if (next <= 1) {
        offsetRef.current = { x: 0, y: 0 };
        setOffset({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    applyZoom(prev => clampZoom(prev + delta));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    hasDraggedRef.current = false;
    if (zoom <= 1) return;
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
    if (!isPanning || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.clientX;
    const dy = e.clientY - panStartRef.current.clientY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      hasDraggedRef.current = true;
    }
    const nextX = panStartRef.current.startX + dx;
    const nextY = panStartRef.current.startY + dy;
    offsetRef.current = { x: nextX, y: nextY };
    if (imgRef.current) {
      imgRef.current.style.transform = `translate3d(${nextX}px, ${nextY}px, 0) scale(${zoom})`;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsPanning(false);
      panStartRef.current = null;
      setOffset({ ...offsetRef.current });
    }
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (hasDraggedRef.current) {
      hasDraggedRef.current = false;
      return;
    }
    onClose();
  };

  const trimmedDescription = (description || "").trim();

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-[500] flex flex-col bg-black/85 backdrop-blur-md animate-in fade-in duration-150 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between px-4 py-2.5 bg-black/60 border-b border-white/10 text-white shrink-0 z-10 gap-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-black text-sm sm:text-base truncate">
            {title || "檢視完整圖片"}
          </span>
          {gallery.length > 1 && (
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-mono font-bold text-[#bb99ff] shrink-0">
              {safeIndex + 1} / {gallery.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {headerActions}
          <button
            type="button"
            onClick={() => applyZoom(prev => clampZoom(prev - 0.25))}
            title="縮小"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 outline-none"
          >
            <ZoomOutIcon className="size-4" />
          </button>
          <span className="text-xs font-mono font-bold w-11 text-center text-gray-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => applyZoom(prev => clampZoom(prev + 0.25))}
            title="放大"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 outline-none"
          >
            <ZoomInIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              offsetRef.current = { x: 0, y: 0 };
              setOffset({ x: 0, y: 0 });
            }}
            title="重置比例"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 outline-none"
          >
            <ResetIcon className="size-4" />
          </button>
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

      <div
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden ${
          zoom > 1 ? (isPanning ? "cursor-grabbing" : "cursor-grab") : "cursor-default"
        }`}
      >
        {gallery.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(prev => (prev - 1 + gallery.length) % gallery.length);
              }}
              title="上一張"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/60 hover:bg-[#bb99ff] hover:text-slate-950 text-white border border-white/15 shadow-lg transition-colors outline-none"
            >
              <ChevronLeftIcon className="size-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(prev => (prev + 1) % gallery.length);
              }}
              title="下一張"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/60 hover:bg-[#bb99ff] hover:text-slate-950 text-white border border-white/15 shadow-lg transition-colors outline-none"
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
          onClick={(e) => e.stopPropagation()}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
            willChange: "transform"
          }}
          className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
        />
      </div>

      {(gallery.length > 1 || trimmedDescription || footerExtra) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="shrink-0 bg-black/75 border-t border-white/10 px-4 py-3 flex flex-col gap-2.5 max-h-[42vh] overflow-y-auto editor-scrollbar"
        >
          {gallery.length > 1 && (
            <div className="flex items-center justify-center gap-2 overflow-x-auto pb-0.5">
              {gallery.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-11 h-11 rounded-lg overflow-hidden border-2 shrink-0 transition-all outline-none ${
                    idx === safeIndex
                      ? "border-[#bb99ff] scale-105 opacity-100"
                      : "border-white/15 opacity-55 hover:opacity-90"
                  }`}
                >
                  <img src={url} alt="" className="w-full h-full object-cover" draggable={false} />
                </button>
              ))}
            </div>
          )}

          {trimmedDescription && (
            <div className="rounded-2xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs leading-relaxed text-gray-200 whitespace-pre-wrap select-text">
              {trimmedDescription}
            </div>
          )}

          {footerExtra}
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