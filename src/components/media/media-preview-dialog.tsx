"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  X,
} from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type MediaPreviewItem = {
  id: string;
  kind: "image" | "pdf";
  url: string;
  downloadUrl?: string;
  name: string;
  width?: number | null;
  height?: number | null;
  byteSize?: number | null;
};

export function formatMediaBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function subscribePdfSupport(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(min-width: 768px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getPdfSupportSnapshot() {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { pdfViewerEnabled?: boolean };
  return (
    nav.pdfViewerEnabled === true &&
    window.matchMedia("(min-width: 768px)").matches
  );
}

function withInlineDisposition(url: string): string {
  if (!url.startsWith("/")) {
    return url;
  }
  const parsed = new URL(url, "http://localhost");
  parsed.searchParams.set("disposition", "inline");
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function PdfFrame({ item }: { item: MediaPreviewItem }) {
  const canEmbed = useSyncExternalStore(
    subscribePdfSupport,
    getPdfSupportSnapshot,
    () => false
  );

  if (canEmbed) {
    return (
      <iframe
        src={`${withInlineDisposition(item.url)}#view=FitH&navpanes=0`}
        title={`PDF preview: ${item.name}`}
        className="size-full border-0 bg-white"
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-xl bg-white/10 text-white">
        <FileText className="size-6" aria-hidden="true" />
      </div>
      <div className="min-w-0 max-w-xs">
        <p className="truncate text-sm font-medium text-white">{item.name}</p>
        <p className="mt-1 text-xs text-white/60">
          PDF
          {typeof item.byteSize === "number"
            ? ` · ${formatMediaBytes(item.byteSize)}`
            : ""}
        </p>
      </div>
      <a
        href={item.downloadUrl ?? item.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          buttonVariants({ variant: "default" }),
          "min-h-11 w-full max-w-xs"
        )}
      >
        Open PDF
      </a>
    </div>
  );
}

function ImageStage({
  item,
  zoomed,
  onToggleZoom,
  onPrev,
  onNext,
  hasMultiple,
}: {
  item: MediaPreviewItem;
  zoomed: boolean;
  onToggleZoom: () => void;
  onPrev: () => void;
  onNext: () => void;
  hasMultiple: boolean;
}) {
  const pointerStartX = useRef<number | null>(null);

  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-auto touch-pan-x touch-pan-y p-0 sm:p-4",
        zoomed ? "items-start justify-start" : ""
      )}
      onPointerDown={(e) => {
        if (!hasMultiple || zoomed) return;
        pointerStartX.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (pointerStartX.current === null) return;
        const deltaX = e.clientX - pointerStartX.current;
        pointerStartX.current = null;
        if (Math.abs(deltaX) >= 50) {
          if (deltaX < 0) onNext();
          else onPrev();
        }
      }}
      onPointerCancel={() => {
        pointerStartX.current = null;
      }}
    >
      <button
        type="button"
        onClick={onToggleZoom}
        aria-pressed={zoomed}
        aria-label={zoomed ? "Zoom out" : "Zoom in"}
        className="flex max-h-full max-w-full cursor-zoom-in items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 aria-pressed:max-h-none aria-pressed:max-w-none aria-pressed:cursor-zoom-out"
      >
        <img
          src={item.url}
          alt={item.name}
          width={item.width ?? 1200}
          height={item.height ?? 900}
          className={cn(
            "select-none transition-transform duration-150 motion-reduce:transition-none",
            zoomed ? "max-w-none" : "max-h-full max-w-full object-contain"
          )}
          style={
            zoomed && item.width && item.width < 600
              ? { width: `${item.width * 2}px` }
              : undefined
          }
        />
      </button>
    </div>
  );
}

export function MediaPreviewDialog({
  items,
  index,
  onIndexChange,
  onOpenChange,
}: {
  items: MediaPreviewItem[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [prevIndex, setPrevIndex] = useState<number | null>(index);
  if (index !== prevIndex) {
    setPrevIndex(index);
    setZoomed(false);
  }

  const currentItem = index !== null ? (items[index] ?? null) : null;
  const hasMultiple = items.length > 1;

  const goPrev = () => {
    if (index === null || !hasMultiple) return;
    onIndexChange((index - 1 + items.length) % items.length);
  };

  const goNext = () => {
    if (index === null || !hasMultiple) return;
    onIndexChange((index + 1) % items.length);
  };

  const barButtonClass =
    "size-11 rounded-full text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

  return (
    <Dialog
      open={currentItem !== null}
      onOpenChange={(open) => {
        if (!open) {
          onIndexChange(null);
        }
        onOpenChange?.(open);
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/80"
        onKeyDown={(e) => {
          if (!hasMultiple) return;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            goPrev();
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            goNext();
          }
        }}
        className="grid h-dvh w-full max-w-none grid-rows-[auto_1fr] gap-0 overflow-hidden rounded-none border-0 bg-black p-0 text-white ring-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:h-[90dvh] sm:max-w-5xl sm:rounded-2xl"
      >
        <DialogHeader className="flex h-14 flex-row items-center gap-1 px-2 sm:px-3">
          <div className="min-w-0 flex-1 pl-1">
            <DialogTitle className="truncate text-sm font-medium text-white/90">
              {currentItem?.name ?? "Media preview"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Use left and right arrow keys to switch files.
            </DialogDescription>
          </div>

          {hasMultiple && index !== null && (
            <div className="flex shrink-0 items-center">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Previous file"
                onClick={goPrev}
                className={barButtonClass}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Button>
              <span
                aria-live="polite"
                className="px-1 text-xs tabular-nums text-white/60"
              >
                {index + 1} / {items.length}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Next file"
                onClick={goNext}
                className={barButtonClass}
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </Button>
            </div>
          )}

          {currentItem && (
            <div className="flex shrink-0 items-center">
              {currentItem.downloadUrl && (
                <a
                  href={currentItem.downloadUrl}
                  download={currentItem.name}
                  rel="noopener noreferrer"
                  aria-label={`Download ${currentItem.name}`}
                  className={cn(
                    "inline-flex items-center justify-center transition-colors",
                    barButtonClass
                  )}
                >
                  <Download className="size-5" aria-hidden="true" />
                </a>
              )}

              <DialogClose
                render={
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Close preview"
                    className={barButtonClass}
                  >
                    <X className="size-5" aria-hidden="true" />
                  </Button>
                }
              />
            </div>
          )}
        </DialogHeader>

        {currentItem && (
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {currentItem.kind === "pdf" ? (
              <PdfFrame item={currentItem} />
            ) : (
              <ImageStage
                item={currentItem}
                zoomed={zoomed}
                onToggleZoom={() => setZoomed((prev) => !prev)}
                onPrev={goPrev}
                onNext={goNext}
                hasMultiple={hasMultiple}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
