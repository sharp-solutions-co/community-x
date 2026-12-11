"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  X,
  ZoomIn,
  ZoomOut,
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
  downloadUrl: string;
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

function PdfFrame({ item }: { item: MediaPreviewItem }) {
  const canEmbed = useSyncExternalStore(
    subscribePdfSupport,
    getPdfSupportSnapshot,
    () => false
  );

  if (canEmbed) {
    return (
      <div className="h-full w-full p-2 sm:p-4">
        <iframe
          src={item.url}
          title={`PDF preview: ${item.name}`}
          className="size-full rounded-md bg-white"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-lg border border-white/15 bg-white/5 p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-md bg-white/10 text-white">
          <FileText className="size-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 max-w-full">
          <p className="truncate text-sm font-semibold text-white">
            {item.name}
          </p>
          <p className="mt-1 text-xs text-white/70">
            PDF
            {typeof item.byteSize === "number"
              ? ` · ${formatMediaBytes(item.byteSize)}`
              : ""}
          </p>
        </div>
        <p className="text-xs text-white/75">
          Inline PDF preview isn&apos;t available in this browser.
        </p>
        <div className="flex w-full flex-col gap-2">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ variant: "default" }),
              "min-h-11 w-full gap-2"
            )}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            <span>Open PDF</span>
          </a>
          <a
            href={item.downloadUrl}
            download={item.name}
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-11 w-full gap-2 border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
            )}
          >
            <Download className="size-4" aria-hidden="true" />
            <span>Download</span>
          </a>
        </div>
      </div>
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
        "relative flex h-full w-full items-center justify-center overflow-auto touch-pan-x touch-pan-y p-3 sm:p-6",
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
      <img
        src={item.url}
        alt={item.name}
        width={item.width ?? 1200}
        height={item.height ?? 900}
        onClick={onToggleZoom}
        className={cn(
          "select-none transition-transform duration-150 motion-reduce:transition-none",
          zoomed
            ? "max-w-none cursor-zoom-out"
            : "max-h-full max-w-full cursor-zoom-in object-contain"
        )}
        style={
          zoomed && item.width && item.width < 600
            ? { width: `${item.width * 2}px` }
            : undefined
        }
      />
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
        className="grid h-dvh max-w-full grid-rows-[auto_1fr] gap-0 overflow-hidden rounded-none border-white/15 bg-black/95 p-0 pb-[env(safe-area-inset-bottom)] text-white sm:h-[92dvh] sm:max-w-5xl sm:rounded-xl"
      >
        <DialogHeader className="flex flex-row items-center justify-between gap-2 border-b border-white/10 px-3 py-2 sm:px-4">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-sm font-medium text-white/95">
              {currentItem?.name ?? "Media preview"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Use left and right arrow keys to switch files.
            </DialogDescription>
            {hasMultiple && index !== null && (
              <p
                aria-live="polite"
                className="text-xs text-white/70 tabular-nums"
              >
                {index + 1} of {items.length}
              </p>
            )}
          </div>

          {currentItem && (
            <div className="flex shrink-0 items-center gap-1">
              {currentItem.kind === "image" && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-pressed={zoomed}
                  aria-label={zoomed ? "Zoom out" : "Zoom in"}
                  onClick={() => setZoomed((prev) => !prev)}
                  className="size-11 rounded-md text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/60"
                >
                  {zoomed ? (
                    <ZoomOut className="size-5" aria-hidden="true" />
                  ) : (
                    <ZoomIn className="size-5" aria-hidden="true" />
                  )}
                </Button>
              )}

              <a
                href={currentItem.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open in new tab"
                className="inline-flex size-11 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <ExternalLink className="size-5" aria-hidden="true" />
              </a>

              <a
                href={currentItem.downloadUrl}
                download={currentItem.name}
                rel="noopener noreferrer"
                aria-label={`Download ${currentItem.name}`}
                className="inline-flex size-11 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <Download className="size-5" aria-hidden="true" />
              </a>

              <DialogClose
                render={
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Close preview"
                    className="size-11 rounded-md text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/60"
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

            {hasMultiple && currentItem.kind === "image" && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label="Previous file"
                  onClick={goPrev}
                  className="absolute left-3 top-1/2 size-11 -translate-y-1/2 rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:ring-white/60"
                >
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label="Next file"
                  onClick={goNext}
                  className="absolute right-3 top-1/2 size-11 -translate-y-1/2 rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:ring-white/60"
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
