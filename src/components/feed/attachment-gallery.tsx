"use client";

import { Download, FileText } from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  const [previewImage, setPreviewImage] = useState<PostAttachmentDTO | null>(
    null
  );

  if (attachments.length === 0) return null;

  const images = attachments.filter((att) => att.kind === "image");
  const pdfs = attachments.filter((att) => att.kind === "pdf");

  return (
    <div className="flex flex-col gap-3">
      {images.length > 0 && (
        <div
          className={
            images.length === 1
              ? "grid grid-cols-1 gap-2"
              : "grid grid-cols-2 gap-2"
          }
        >
          {images.map((img) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setPreviewImage(img)}
              className="group relative overflow-hidden rounded-lg border bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`View image ${img.originalName}`}
            >
              <img
                src={img.url}
                alt={img.originalName}
                width={img.width ?? 800}
                height={img.height ?? 600}
                loading="lazy"
                decoding="async"
                className={
                  compact
                    ? "max-h-72 w-full object-cover transition-transform group-hover:scale-[1.01]"
                    : "max-h-[28rem] w-full object-contain"
                }
              />
            </button>
          ))}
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
              className="flex min-h-14 items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          if (!open) setPreviewImage(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-10 text-base">
              {previewImage?.originalName ?? "Image preview"}
            </DialogTitle>
          </DialogHeader>
          {previewImage && (
            <img
              src={previewImage.url}
              alt={previewImage.originalName}
              width={previewImage.width ?? 1200}
              height={previewImage.height ?? 900}
              className="max-h-[75dvh] w-full rounded-md object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
