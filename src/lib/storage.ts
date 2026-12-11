import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export function getLocalUploadRoot(): string {
  return path.resolve(
    process.env.LOCAL_UPLOAD_DIR?.trim() || path.join(process.cwd(), ".uploads")
  );
}

function hasLocalUploadConfigured(): boolean {
  return Boolean(process.env.LOCAL_UPLOAD_DIR?.trim());
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]"
  );
}

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const rawEndpoint = process.env.R2_ENDPOINT?.trim();
  const endpoint =
    rawEndpoint ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    throw new Error("Invalid R2_ENDPOINT URL.");
  }

  const allowLoopbackHttp =
    process.env.NODE_ENV !== "production" &&
    parsedEndpoint.protocol === "http:" &&
    isLoopbackHost(parsedEndpoint.hostname);
  if (parsedEndpoint.protocol !== "https:" && !allowLoopbackHttp) {
    throw new Error("R2_ENDPOINT must use HTTPS.");
  }

  return { endpoint, accessKeyId, secretAccessKey, bucket };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

function createR2Client(config: NonNullable<ReturnType<typeof getR2Config>>) {
  return new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

function resolveLocalPath(storageKey: string): string {
  const root = getLocalUploadRoot();
  const normalized = storageKey.replace(/^\/+/, "");
  const resolved = path.resolve(root, normalized);
  if (!resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error("Invalid storage key.");
  }
  return resolved;
}

export function sanitizeFilename(rawName: string, fallbackExt: string): string {
  const base = path.basename(rawName || `file.${fallbackExt}`);
  const cleaned = base
    .replace(/[^\w.\- ]+/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 120);
  return cleaned || `file.${fallbackExt}`;
}

export async function putMediaObject({
  storageKey,
  body,
  mimeType,
  originalName,
  kind,
}: {
  storageKey: string;
  body: Buffer;
  mimeType: string;
  originalName: string;
  kind: "image" | "pdf";
}): Promise<void> {
  const r2 = getR2Config();
  if (r2) {
    const client = createR2Client(r2);
    const disposition =
      kind === "pdf"
        ? `attachment; filename="${originalName.replace(/"/g, "")}"`
        : "inline";

    await client.send(
      new PutObjectCommand({
        Bucket: r2.bucket,
        Key: storageKey,
        Body: body,
        ContentType: mimeType,
        ContentDisposition: disposition,
        CacheControl: "private, max-age=31536000, immutable",
      })
    );
    return;
  }

  if (process.env.NODE_ENV === "production" && !hasLocalUploadConfigured()) {
    throw new Error("Media storage is not configured.");
  }

  const targetPath = resolveLocalPath(storageKey);
  await mkdir(path.dirname(targetPath), { recursive: true });
  await writeFile(targetPath, body);
}

export function parseMediaDisposition(
  requestUrl: string,
  defaultDisposition: "inline" | "attachment" = "inline"
): "inline" | "attachment" {
  const param = new URL(requestUrl).searchParams.get("disposition");
  if (param === "attachment") return "attachment";
  if (param === "inline") return "inline";
  return defaultDisposition;
}

export function buildContentDisposition(
  type: "inline" | "attachment",
  name: string
): string {
  const cleaned = name.replace(/[\u0000-\u001f\u007f"\\]/g, "_").trim() || "file";
  const asciiFallback = cleaned.replace(/[^\x20-\x7e]/g, "_");
  return `${type}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(cleaned)}`;
}

export async function getMediaSignedReadUrl({
  storageKey,
  mimeType,
  originalName,
  disposition = "inline",
}: {
  storageKey: string;
  mimeType: string;
  originalName: string;
  kind?: "image" | "pdf";
  disposition?: "inline" | "attachment";
}): Promise<string | null> {
  const r2 = getR2Config();
  if (!r2) {
    return null;
  }

  const client = createR2Client(r2);
  const contentDisposition = buildContentDisposition(disposition, originalName);

  const command = new GetObjectCommand({
    Bucket: r2.bucket,
    Key: storageKey,
    ResponseContentType: mimeType,
    ResponseContentDisposition: contentDisposition,
    ResponseCacheControl: "private, no-store",
  });

  return getSignedUrl(client, command, { expiresIn: 300 });
}

export async function readLocalMediaObject(storageKey: string): Promise<Buffer> {
  const targetPath = resolveLocalPath(storageKey);
  return readFile(targetPath);
}

export async function deleteMediaObject(storageKey: string): Promise<void> {
  const r2 = getR2Config();
  if (r2) {
    const client = createR2Client(r2);
    await client.send(
      new DeleteObjectCommand({
        Bucket: r2.bucket,
        Key: storageKey,
      })
    );
    return;
  }

  if (process.env.NODE_ENV === "production" && !hasLocalUploadConfigured()) {
    return;
  }

  const targetPath = resolveLocalPath(storageKey);
  try {
    await unlink(targetPath);
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      err.code === "ENOENT"
    ) {
      return;
    }
    throw err;
  }
}
