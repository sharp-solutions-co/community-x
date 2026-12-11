import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const receiptPayloadSchema = z.object({
  key: z.string().min(1),
  uploaderId: z.string().min(1),
  scope: z.enum(["post", "comment", "avatar"]),
  kind: z.enum(["image", "pdf"]),
  originalName: z.string().min(1).max(255),
  mimeType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]),
  byteSize: z.number().int().positive().max(10_485_760),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  exp: z.number().int().positive(),
});

export type MediaUploadReceiptPayload = z.infer<typeof receiptPayloadSchema>;

export function getMediaSigningSecret(): string {
  const secret =
    process.env.BETTER_AUTH_SECRET?.trim() || process.env.AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required for media receipts.");
  }
  return secret;
}

export function signMediaReceipt(payload: MediaUploadReceiptPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = createHmac("sha256", getMediaSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyMediaReceipt(
  token: string,
  expected: { uploaderId: string; scope: "post" | "comment" | "avatar" }
): MediaUploadReceiptPayload | null {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getMediaSigningSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const json = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    const parsed = receiptPayloadSchema.safeParse(json);
    if (!parsed.success) return null;
    if (parsed.data.exp <= Date.now()) return null;
    if (parsed.data.uploaderId !== expected.uploaderId) return null;
    if (parsed.data.scope !== expected.scope) return null;
    if (
      (expected.scope === "comment" || expected.scope === "avatar") &&
      parsed.data.kind !== "image"
    ) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}
