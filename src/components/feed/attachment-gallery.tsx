"use client";

import { Download, Eye, FileText } from "lucide-react";
import { useState } from "react";
import {
  formatMediaBytes,
  MediaPreviewDialog,
  type MediaPreviewItem,
} from "@/components/media/media-preview-dialog";
import { cn } from "@/lib/utils";
import type { PostAttachmentDTO } from "@/modules/feed/queries";

function withDispositionAttachment(url: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}disposition=attachment`;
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

  const previewItems: MediaPreviewItem[] = [...images, ...pdfs].map((att) => ({
    id: att.id,
    kind: att.kind,
    url: att.url,
    downloadUrl: withDispositionAttachment(att.url),
    name: att.originalName,
    width: att.width,
    height: att.height,
    byteSize: att.byteSize,
  }));

  const visibleImages =
    compact && images.length > 4 ? images.slice(0, 4) : images;
  const extraImageCount = compact ? Math.max(0, images.length - 4) : 0;

  return (
    <div className="flex flex-col gap-3">
      {visibleImages.length > 0 && (
        <div
          className={cn(
            "grid gap-2",
            visibleImages.length === 1 ? "grid-cols-1" : "grid-cols-2"
          )}
        >
          {visibleImages.map((img, idx) => {
            const isHeroThree = visibleImages.length === 3 && idx === 0;
            const showOverflowBadge =
              extraImageCount > 0 && idx === visibleImages.length - 1;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setPreviewIndex(idx)}
                className={cn(
                  "group relative overflow-hidden rounded-lg border border-border bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
                      ? visibleImages.length === 1
                        ? "aspect-[16/10] max-h-80 object-cover"
                        : isHeroThree
                          ? "aspect-[16/9] object-cover"
                          : "aspect-[4/3] object-cover"
                      : "max-h-[28rem] object-contain"
                  )}
                />
                {showOverflowBadge && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white">
                    +{extraImageCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {pdfs.length > 0 && (
        <div className="flex flex-col gap-2">
          {pdfs.map((pdf, idx) => {
            const previewItemIndex = images.length + idx;
            return (
              <div
                key={pdf.id}
                className="flex min-h-14 items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 pl-3 pr-1.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => setPreviewIndex(previewItemIndex)}
                  aria-label={`Preview ${pdf.originalName}`}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FileText
                    className="size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {pdf.originalName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      PDF · {formatMediaBytes(pdf.byteSize)}
                    </p>
                  </div>
                  <span className="hidden items-center gap-1 text-xs font-medium text-primary sm:inline-flex">
                    <Eye className="size-3.5" aria-hidden="true" />
                    <span>Preview</span>
                  </span>
                </button>

                <a
                  href={withDispositionAttachment(pdf.url)}
                  download={pdf.originalName}
                  rel="noopener noreferrer"
                  aria-label={`Download ${pdf.originalName}`}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Download className="size-4" aria-hidden="true" />
                </a>
              </div>
            );
          })}
        </div>
      )}

      <MediaPreviewDialog
        items={previewItems}
        index={previewIndex}
        onIndexChange={setPreviewIndex}
      />
    </div>
  );
}
