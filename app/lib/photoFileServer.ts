import "server-only";

import sharp from "sharp";
import { hasExpectedRasterSignature } from "./imageSafetyServer";
import { photoFileLimit, photoFileTypes } from "./photoFiles";

type PhotoFileProblem = { error: string; status: number; code: string };

const tooLarge: PhotoFileProblem = {
  error: "The photo must be 4 MB or smaller.",
  status: 413,
  code: "photo_too_large",
};
const notAnImage: PhotoFileProblem = {
  error: "This file is not a valid image. Choose another photo.",
  status: 415,
  code: "invalid_photo_data",
};

/**
 * A photo from a form as a compact WebP picture. It is opened and written
 * anew: it stands upright, holds nothing the camera noted in it, such as a
 * place, and nothing that only pretends to be a photo gets through.
 */
export async function readPhotoFile(
  file: File,
): Promise<
  { picture: Buffer; width: number; height: number } | PhotoFileProblem
> {
  const type = file.type.toLowerCase();
  if (!photoFileTypes.some((known) => known === type) || !file.size) {
    return {
      error: "Use a JPG, PNG, WebP or AVIF photo.",
      status: 415,
      code: "invalid_photo_type",
    };
  }
  if (file.size > photoFileLimit) return tooLarge;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!hasExpectedRasterSignature(bytes, type)) return notAnImage;
  try {
    const { data: picture, info } = await sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "warning",
      animated: false,
    })
      .rotate()
      .resize({
        width: 1920,
        height: 1440,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return picture.byteLength > photoFileLimit
      ? tooLarge
      : { picture, width: info.width, height: info.height };
  } catch {
    return notAnImage;
  }
}
