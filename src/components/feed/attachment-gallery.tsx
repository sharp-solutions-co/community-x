"use client";

import { ChevronLeft, ChevronRight, Download, FileText } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { PostAttachmentDTO } from "@/modules/feed/queries";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentGallery({
  attachments,
  compact = false,
}: {
  attachments: PostAttachmentDTO[];
  compact?: boolean;
}) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  if (attachments.length === 0) return null;

  const images = attachments.filter((att) => att.kind === "image");
  const pdfs = attachments.filter((att) => att.kind === "pdf");
  const previewImage =
    previewIndex !== null ? (images[previewIndex] ?? null) : null;

  return (
    <div className="flex flex-col gap-3">
      {images.length > 0 && (
        <div
          className={cn(
            "grid gap-2",
            images.length === 1 ? "grid-cols-1" : "grid-cols-2"
          )}
        >
          {images.map((img, idx) => {
            const isHeroThree = images.length === 3 && idx === 0;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setPreviewIndex(idx)}
                className={cn(
                  "group relative overflow-hidden rounded-xl border border-border/70 bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isHeroThree && "col-span-2"
                )}
                aria-label={`View image ${img.originalName}`}
              >
                <img
                  src={img.url}
                  alt={img.originalName}
                  width={img.width ?? 800}
                  height={img.height ?? 600}
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    "w-full transition-transform duration-200 group-hover:scale-[1.01] motion-reduce:transform-none",
                    compact
                      ? images.length === 1
                        ? "aspect-[16/10] max-h-80 object-cover"
                        : isHeroThree
                          ? "aspect-[16/9] object-cover"
                          : "aspect-[4/3] object-cover"
                      : "max-h-[28rem] object-contain"
                  )}
                />
              </button>
            );
          })}
        </div>
      )}

      {pdfs.length > 0 && (
        <div className="flex flex-col gap-2">
          {pdfs.map((pdf) => (
            <a
              key={pdf.id}
              href={pdf.url}
              download={pdf.originalName}
              rel="noopener noreferrer"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="size-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {pdf.originalName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    PDF · {formatBytes(pdf.byteSize)}
                  </p>
                </div>
              </div>
              <Download className="size-4 shrink-0 text-muted-foreground" />
            </a>
          ))}
        </div>
      )}

      <Dialog
        open={previewImage !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewIndex(null);
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-hidden border-white/15 bg-black/95 p-0 text-white sm:max-w-4xl">
          <DialogHeader className="border-b border-white/10 px-4 py-3">
            <DialogTitle className="truncate pr-10 text-sm font-medium text-white/90">
              {previewImage?.originalName ?? "Image preview"}
              {images.length > 1 && previewIndex !== null
                ? ` (${previewIndex + 1} / ${images.length})`
                : ""}
            </DialogTitle>
          </DialogHeader>
          {previewImage && (
            <div className="relative flex items-center justify-center p-3 sm:p-6">
              <img
                src={previewImage.url}
                alt={previewImage.originalName}
                width={previewImage.width ?? 1200}
                height={previewImage.height ?? 900}
                className="max-h-[75dvh] w-full object-contain"
              />
              {images.length > 1 && previewIndex !== null && (
                <>
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    aria-label="Previous image"
                    onClick={() =>
                      setPreviewIndex(
                        (previewIndex - 1 + images.length) % images.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <ChevronLeft className="size-5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    aria-label="Next image"
                    onClick={() =>
                      setPreviewIndex((previewIndex + 1) % images.length)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <ChevronRight className="size-5" />
                  </Button>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
