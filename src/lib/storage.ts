import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), ".uploads");

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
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
  const normalized = storageKey.replace(/^\/+/, "");
  const resolved = path.resolve(LOCAL_UPLOAD_ROOT, normalized);
  if (!resolved.startsWith(`${LOCAL_UPLOAD_ROOT}${path.sep}`)) {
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

  if (process.env.NODE_ENV === "production") {
    throw new Error("Media storage is not configured.");
  }

  const targetPath = resolveLocalPath(storageKey);
  await mkdir(path.dirname(targetPath), { recursive: true });
  await writeFile(targetPath, body);
}

export async function getMediaSignedReadUrl({
  storageKey,
  mimeType,
  originalName,
  kind,
}: {
  storageKey: string;
  mimeType: string;
  originalName: string;
  kind: "image" | "pdf";
}): Promise<string | null> {
  const r2 = getR2Config();
  if (!r2) {
    return null;
  }

  const client = createR2Client(r2);
  const disposition =
    kind === "pdf"
      ? `attachment; filename="${originalName.replace(/"/g, "")}"`
      : "inline";

  const command = new GetObjectCommand({
    Bucket: r2.bucket,
    Key: storageKey,
    ResponseContentType: mimeType,
    ResponseContentDisposition: disposition,
  });

  return getSignedUrl(client, command, { expiresIn: 300 });
}

export async function readLocalMediaObject(storageKey: string): Promise<Buffer> {
  const targetPath = resolveLocalPath(storageKey);
  return readFile(targetPath);
}
