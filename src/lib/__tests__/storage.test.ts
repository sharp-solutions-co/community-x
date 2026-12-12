import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildContentDisposition,
  deleteMediaObject,
  getLocalUploadRoot,
  parseMediaDisposition,
  putMediaObject,
  readLocalMediaObject,
} from "../storage";

test("parseMediaDisposition respects defaultDisposition and explicit query params", () => {
  assert.equal(
    parseMediaDisposition("https://example.com/api/media/attachments/1"),
    "inline"
  );
  assert.equal(
    parseMediaDisposition(
      "https://example.com/api/media/attachments/1",
      "attachment"
    ),
    "attachment"
  );
  assert.equal(
    parseMediaDisposition(
      "https://example.com/api/media/attachments/1?disposition=inline",
      "attachment"
    ),
    "inline"
  );
  assert.equal(
    parseMediaDisposition(
      "https://example.com/api/media/attachments/1?disposition=attachment",
      "inline"
    ),
    "attachment"
  );
  assert.equal(
    parseMediaDisposition(
      "https://example.com/api/media/attachments/1?disposition=other",
      "attachment"
    ),
    "attachment"
  );
});

test("buildContentDisposition sanitizes header-breaking characters", () => {
  const header = buildContentDisposition("attachment", 'my "file"\r\n.pdf');
  assert.match(header, /^attachment; filename="my _file___\.pdf"; filename\*=UTF-8''/);
});

test("LOCAL_UPLOAD_DIR supports put, read, and delete even in production mode", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "community-x-upload-"));
  const mutableEnv = process.env as Record<string, string | undefined>;
  const prevUploadDir = mutableEnv.LOCAL_UPLOAD_DIR;
  const prevNodeEnv = mutableEnv.NODE_ENV;
  const prevR2Bucket = mutableEnv.R2_BUCKET_NAME;

  try {
    mutableEnv.LOCAL_UPLOAD_DIR = tempDir;
    mutableEnv.NODE_ENV = "production";
    delete mutableEnv.R2_BUCKET_NAME;

    assert.equal(getLocalUploadRoot(), path.resolve(tempDir));

    const key = "media/avatars/user-1/avatar.webp";
    const payload = Buffer.from("webp-bytes");
    await putMediaObject({
      storageKey: key,
      body: payload,
      mimeType: "image/webp",
      originalName: "avatar.webp",
      kind: "image",
    });

    const loaded = await readLocalMediaObject(key);
    assert.deepEqual(loaded, payload);

    await deleteMediaObject(key);
    await assert.rejects(() => readLocalMediaObject(key));
  } finally {
    if (prevUploadDir === undefined) {
      delete mutableEnv.LOCAL_UPLOAD_DIR;
    } else {
      mutableEnv.LOCAL_UPLOAD_DIR = prevUploadDir;
    }
    if (prevNodeEnv === undefined) {
      delete mutableEnv.NODE_ENV;
    } else {
      mutableEnv.NODE_ENV = prevNodeEnv;
    }
    if (prevR2Bucket === undefined) {
      delete mutableEnv.R2_BUCKET_NAME;
    } else {
      mutableEnv.R2_BUCKET_NAME = prevR2Bucket;
    }
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("putMediaObject fails closed in production when neither R2 nor LOCAL_UPLOAD_DIR is set", async () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const prevUploadDir = mutableEnv.LOCAL_UPLOAD_DIR;
  const prevNodeEnv = mutableEnv.NODE_ENV;
  const prevR2Bucket = mutableEnv.R2_BUCKET_NAME;

  try {
    delete mutableEnv.LOCAL_UPLOAD_DIR;
    delete mutableEnv.R2_BUCKET_NAME;
    mutableEnv.NODE_ENV = "production";

    await assert.rejects(
      () =>
        putMediaObject({
          storageKey: "media/post/user-1/file.png",
          body: Buffer.from("x"),
          mimeType: "image/png",
          originalName: "file.png",
          kind: "image",
        }),
      /Media storage is not configured/
    );
  } finally {
    if (prevUploadDir === undefined) {
      delete mutableEnv.LOCAL_UPLOAD_DIR;
    } else {
      mutableEnv.LOCAL_UPLOAD_DIR = prevUploadDir;
    }
    if (prevNodeEnv === undefined) {
      delete mutableEnv.NODE_ENV;
    } else {
      mutableEnv.NODE_ENV = prevNodeEnv;
    }
    if (prevR2Bucket === undefined) {
      delete mutableEnv.R2_BUCKET_NAME;
    } else {
      mutableEnv.R2_BUCKET_NAME = prevR2Bucket;
    }
  }
});
