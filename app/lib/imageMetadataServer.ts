import "server-only";

import sharp from "sharp";

/**
 * A photo shown to other people must not carry what a camera hides inside it,
 * such as the GPS position. Resizing in storage normally drops these details,
 * so only a photo that still has some is encoded again.
 */
export async function withoutHiddenPhotoDetails(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const photo = sharp(bytes, {
    limitInputPixels: 40_000_000,
    failOn: "error",
  });
  const details = await photo.metadata();
  if (!details.exif && !details.xmp && !details.iptc) return bytes;

  // Turning the photo upright first: its orientation is one of the details.
  return new Uint8Array(await photo.rotate().toBuffer());
}
