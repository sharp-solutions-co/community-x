import assert from "node:assert/strict";
import test from "node:test";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import {
  getSeedAssetCatalog,
  renderSeedImage,
  renderSeedPdf,
} from "../seed-media";

test("renderSeedImage produces valid WebP, PNG, and JPEG buffers with exact metadata", async () => {
  const catalog = getSeedAssetCatalog();
  assert.ok(catalog.images.length >= 10);

  const formats = new Set(catalog.images.map((item) => item.format));
  assert.ok(formats.has("webp"));
  assert.ok(formats.has("png"));
  assert.ok(formats.has("jpeg"));

  for (const spec of catalog.images) {
    const asset = await renderSeedImage(spec);
    const detected = await fileTypeFromBuffer(asset.body);
    const meta = await sharp(asset.body).metadata();

    assert.equal(asset.kind, "image");
    assert.equal(detected?.mime, asset.mimeType);
    assert.equal(asset.byteSize, asset.body.byteLength);
    assert.ok(asset.byteSize > 0 && asset.byteSize <= 5 * 1024 * 1024);
    assert.equal(asset.width, meta.width);
    assert.equal(asset.height, meta.height);
    assert.ok((asset.width ?? 0) >= 400 && (asset.height ?? 0) >= 300);
    assert.ok(asset.storageKey.startsWith("media/seed/"));
  }
});

test("renderSeedPdf produces a valid single-page PDF buffer", async () => {
  const catalog = getSeedAssetCatalog();
  assert.ok(catalog.pdfs.length >= 2);

  for (const spec of catalog.pdfs) {
    const asset = renderSeedPdf(spec);
    const detected = await fileTypeFromBuffer(asset.body);

    assert.equal(asset.kind, "pdf");
    assert.equal(asset.mimeType, "application/pdf");
    assert.equal(detected?.mime, "application/pdf");
    assert.equal(asset.byteSize, asset.body.byteLength);
    assert.equal(asset.width, null);
    assert.equal(asset.height, null);
    assert.ok(asset.byteSize > 0 && asset.byteSize <= 10 * 1024 * 1024);
    assert.ok(asset.storageKey.startsWith("media/seed/"));
  }
});
