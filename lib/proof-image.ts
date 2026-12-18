/**
 * Re-encoding of payment screenshots (Step D). Decoding and saving a fresh JPEG drops EXIF, GPS and
 * every other piece of metadata: sharp writes none unless asked. Server only (sharp is native code).
 */

import sharp from "sharp";

/** Decode, turn upright, shrink to at most 2000px, and save as a fresh JPEG with no metadata. */
export async function reencodeProof(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: 50_000_000, failOn: "error" })
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
