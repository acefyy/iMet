import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { normalizeImage } from "./image-processing";

async function fixture(format: "jpeg" | "png" | "webp", options: { width?: number; height?: number } = {}) {
  return sharp({ create: { width: options.width ?? 48, height: options.height ?? 32, channels: 3, background: { r: 171, g: 119, b: 83 } } })[format]().toBuffer();
}

describe("private image normalization", () => {
  it.each([
    ["image/jpeg", "jpeg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ] as const)("decodes %s and produces metadata-free WebP", async (contentType, format) => {
    const source = await fixture(format);
    const output = await normalizeImage(source, contentType);
    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBe(48);
    expect(metadata.height).toBe(32);
    expect(metadata.exif).toBeUndefined();
    expect(metadata.iptc).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
  });

  it("rejects unsupported types and type mismatches", async () => {
    const jpeg = await fixture("jpeg");
    await expect(normalizeImage(jpeg, "image/gif")).rejects.toMatchObject({ status: 415 });
    await expect(normalizeImage(jpeg, "image/png")).rejects.toMatchObject({ status: 415 });
  });

  it("rejects dimensions beyond the per-side and pixel limits", async () => {
    const tooWide = await fixture("png", { width: 8_001, height: 1 });
    await expect(normalizeImage(tooWide, "image/png")).rejects.toMatchObject({ status: 413 });
  });

  it("rejects invalid and animated images", async () => {
    await expect(normalizeImage(new Uint8Array([1, 2, 3, 4]), "image/webp")).rejects.toMatchObject({ status: 400 });
    const animated = await sharp({ create: { width: 12, height: 12, channels: 4, background: "red" } }).gif({ loop: 0, delay: 100 }).toBuffer();
    await expect(normalizeImage(animated, "image/webp")).rejects.toMatchObject({ status: 415 });
  });
});
