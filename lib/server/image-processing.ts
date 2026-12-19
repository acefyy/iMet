import "server-only";
import sharp from "sharp";
import { HttpError } from "./http";

const MAX_INPUT_PIXELS = 40_000_000;
const MAX_IMAGE_DIMENSION = 8_000;
const OUTPUT_MAX_DIMENSION = 2_400;
const supportedTypes = new Map<string, string>([
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function normalizeImage(input: Uint8Array, contentType: string | null): Promise<Buffer> {
  const mediaType = contentType?.split(";")[0].trim().toLowerCase() ?? "";
  const expectedFormat = supportedTypes.get(mediaType);
  if (!expectedFormat) throw new HttpError(415, "Choose a JPEG, PNG, or WebP image.");
  if (input.byteLength === 0) throw new HttpError(400, "Choose an image to upload.");

  try {
    const image = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", animated: true });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat) throw new HttpError(415, "The image content does not match its file type.");
    if (!metadata.width || !metadata.height || metadata.width > MAX_IMAGE_DIMENSION || metadata.height > MAX_IMAGE_DIMENSION || metadata.width * metadata.height > MAX_INPUT_PIXELS) {
      throw new HttpError(413, "Choose an image with dimensions up to 8,000 pixels per side and 40 megapixels total.");
    }
    if ((metadata.pages ?? 1) > 1) throw new HttpError(415, "Animated images are not supported.");
    return await image.rotate().resize({ width: OUTPUT_MAX_DIMENSION, height: OUTPUT_MAX_DIMENSION, fit: "inside", withoutEnlargement: true }).webp({ quality: 82, effort: 4 }).toBuffer();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "That image could not be decoded. Choose a valid JPEG, PNG, or WebP image.");
  }
}
