import { fileTypeFromBuffer } from "file-type";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { auth } from "@/lib/auth";
import { getMediaSigningSecret, signMediaReceipt } from "@/lib/media-receipt";
import { isActivelyBanned } from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { putMediaObject, sanitizeFilename } from "@/lib/storage";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_UPLOAD_BODY_BYTES = MAX_PDF_BYTES + 256 * 1024;
const MAX_INPUT_PIXELS = 25_000_000;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export async function POST(request: Request) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isActivelyBanned(session.user)) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  const limit = await consumeRateLimit(
    `media:upload:${session.user.id}`,
    20,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  try {
    getMediaSigningSecret();
  } catch {
    return NextResponse.json(
      { error: "Media uploads are not configured." },
      { status: 503 }
    );
  }

  const contentLengthRaw = request.headers.get("content-length");
  if (contentLengthRaw) {
    const contentLength = Number(contentLengthRaw);
    if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BODY_BYTES) {
      return NextResponse.json(
        { error: "Upload payload exceeds maximum allowed size." },
        { status: 413 }
      );
    }
  }

  let formData: FormData;
  try {
    if (request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_UPLOAD_BODY_BYTES) {
          await reader.cancel();
          return NextResponse.json(
            { error: "Upload payload exceeds maximum allowed size." },
            { status: 413 }
          );
        }
        chunks.push(value);
      }
      formData = await new Response(Buffer.concat(chunks), {
        headers: request.headers,
      }).formData();
    } else {
      formData = await request.formData();
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form data." },
      { status: 400 }
    );
  }

  const scopeRaw = formData.get("scope");
  const scope =
    scopeRaw === "comment"
      ? "comment"
      : scopeRaw === "post"
        ? "post"
        : scopeRaw === "avatar"
          ? "avatar"
          : null;
  if (!scope) {
    return NextResponse.json(
      { error: "Upload scope must be post, comment, or avatar." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "A file is required." }, { status: 400 });
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 10 MB maximum size." },
      { status: 413 }
    );
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(rawBuffer);

  if (!detected) {
    return NextResponse.json(
      { error: "Unsupported file format. Only JPEG, PNG, WebP, and PDF are allowed." },
      { status: 415 }
    );
  }

  const isImage = ALLOWED_IMAGE_MIMES.has(detected.mime);
  const isPdf = detected.mime === "application/pdf";

  if (!isImage && !(isPdf && scope === "post")) {
    return NextResponse.json(
      {
        error:
          scope === "comment"
            ? "Comments only allow JPEG, PNG, or WebP images."
            : scope === "avatar"
              ? "Profile photos only allow JPEG, PNG, or WebP images."
              : "Only JPEG, PNG, WebP images and PDF documents are allowed. Videos are not permitted.",
      },
      { status: 415 }
    );
  }

  if (isImage && rawBuffer.byteLength > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Images must be 5 MB or smaller." },
      { status: 413 }
    );
  }

  let finalBuffer = rawBuffer;
  let finalMime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf" =
    detected.mime as
      | "image/jpeg"
      | "image/png"
      | "image/webp"
      | "application/pdf";
  let width: number | null = null;
  let height: number | null = null;
  let ext = detected.ext;

  if (isImage) {
    try {
      const basePipeline = sharp(rawBuffer, {
        limitInputPixels: MAX_INPUT_PIXELS,
        failOn: "error",
      }).rotate();

      const encoded =
        scope === "avatar"
          ? await basePipeline
              .resize({
                width: 256,
                height: 256,
                fit: "cover",
                position: "attention",
              })
              .webp({ quality: 84 })
              .toBuffer({ resolveWithObject: true })
          : detected.mime === "image/png"
            ? await basePipeline
                .resize({
                  width: 1600,
                  height: 1600,
                  fit: "inside",
                  withoutEnlargement: true,
                })
                .png({ compressionLevel: 9 })
                .toBuffer({ resolveWithObject: true })
            : detected.mime === "image/webp"
              ? await basePipeline
                  .resize({
                    width: 1600,
                    height: 1600,
                    fit: "inside",
                    withoutEnlargement: true,
                  })
                  .webp({ quality: 82 })
                  .toBuffer({ resolveWithObject: true })
              : await basePipeline
                  .resize({
                    width: 1600,
                    height: 1600,
                    fit: "inside",
                    withoutEnlargement: true,
                  })
                  .jpeg({ quality: 85, mozjpeg: true })
                  .toBuffer({ resolveWithObject: true });

      finalBuffer = encoded.data;
      width = encoded.info.width;
      height = encoded.info.height;
      finalMime =
        scope === "avatar"
          ? "image/webp"
          : detected.mime === "image/png"
            ? "image/png"
            : detected.mime === "image/webp"
              ? "image/webp"
              : "image/jpeg";
      ext =
        finalMime === "image/png"
          ? "png"
          : finalMime === "image/webp"
            ? "webp"
            : "jpg";
    } catch {
      return NextResponse.json(
        { error: "Could not process image file." },
        { status: 400 }
      );
    }
  }

  const kind: "image" | "pdf" = isPdf ? "pdf" : "image";
  const originalName = sanitizeFilename(file.name, ext);
  const scopeFolder = scope === "avatar" ? "avatars" : scope;
  const storageKey = `media/${scopeFolder}/${session.user.id}/${crypto.randomUUID()}.${ext}`;

  try {
    await putMediaObject({
      storageKey,
      body: finalBuffer,
      mimeType: finalMime,
      originalName,
      kind,
    });
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes("not configured")
        ? "Media storage is not configured."
        : "Failed to store uploaded file.";
    return NextResponse.json({ error: message }, { status: 503 });
  }

  const receipt = signMediaReceipt({
    key: storageKey,
    uploaderId: session.user.id,
    scope,
    kind,
    originalName,
    mimeType: finalMime,
    byteSize: finalBuffer.byteLength,
    width,
    height,
    exp: Date.now() + 30 * 60 * 1000,
  });

  return NextResponse.json({
    receipt,
    kind,
    originalName,
    mimeType: finalMime,
    byteSize: finalBuffer.byteLength,
    width,
    height,
  });
}
