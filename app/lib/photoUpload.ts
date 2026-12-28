// Gets a chosen photo ready for upload on the member's own device.

import { isMissingPart } from "./missingPart";

const maximumPhotoEdge = 2560;
const photoQuality = 0.86;
const largePhotoBytes = 3 * 1024 * 1024;

/** File picker filter for photos, including the iPhone format. */
export const photoInputAccept =
  "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif";

function isHeicFile(file: File) {
  return (
    /^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || "")
  );
}

/**
 * iPhone (HEIC) photos become JPEG, very large photos are scaled down so they
 * also upload over a weak connection at sea, and hidden details a camera
 * stores inside a photo, such as the GPS position, are left out. Null when an
 * iPhone photo cannot be opened here.
 */
export async function preparePhotoUpload(file: File): Promise<File | null> {
  const heic = isHeicFile(file);
  if (!heic && !/^image\/(?:jpeg|png|webp|avif)$/i.test(file.type)) return file;
  // What cannot be drawn anew is stored as it is, unless no browser shows it.
  const asItIs = heic ? null : file;

  let photo = await openPhoto(file);
  if (!photo && heic) photo = await openHeicPhoto(file);
  if (!photo) return asItIs;

  const longestEdge = Math.max(photo.naturalWidth, photo.naturalHeight);
  const alreadyClean =
    !heic &&
    file.type !== "image/jpeg" &&
    file.size <= largePhotoBytes &&
    longestEdge <= maximumPhotoEdge &&
    !(await carriesCameraDetails(file));
  if (alreadyClean) return file;

  const scale = Math.min(1, maximumPhotoEdge / longestEdge);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) return asItIs;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", photoQuality),
  );
  if (!blob) return asItIs;
  const baseName = (file.name || "photo").replace(/\.[^.]+$/, "") || "photo";
  return new File([blob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: file.lastModified,
  });
}

/** Looks for the labels PNG, WebP and AVIF files put before such details. */
async function carriesCameraDetails(file: File) {
  const content = new TextDecoder("latin1").decode(await file.arrayBuffer());
  return /EXIF|eXIf|Exif|XMP |ns\.adobe\.com\/xap/.test(content);
}

async function openPhoto(source: Blob) {
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image.naturalWidth && image.naturalHeight ? image : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Chrome and Firefox cannot read HEIC; the converter loads only when needed. */
async function openHeicPhoto(file: File) {
  try {
    const { heicTo } = await import("heic-to/csp");
    return openPhoto(
      await heicTo({ blob: file, type: "image/jpeg", quality: 0.94 }),
    );
  } catch (error) {
    if (isMissingPart(error)) throw error;
    return null;
  }
}
