import { photoInSize } from "./photoSizes";

/**
 * A picture for a PDF (JPEG), cut to this many pixels. A photo that no longer
 * exists is left out; without a connection there is no PDF. What is
 * transparent shows `background`.
 */
export async function pictureOf(
  link: string,
  width: number,
  height: number,
  background = "#052440",
  /** All of it, with a margin, instead of a part that fills the place. */
  whole = false,
) {
  if (!link) return "";
  const response = await fetch(photoInSize(link, "medium"));
  if (response.status === 404) return "";
  if (!response.ok) throw new Error(`Photo for a PDF: ${response.status}`);
  const photo = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const surface = canvas.getContext("2d");
  if (!surface) throw new Error("This browser cannot draw pictures.");
  surface.fillStyle = background;
  surface.fillRect(0, 0, width, height);
  surface.imageSmoothingQuality = "high";
  const scale = Math[whole ? "min" : "max"](
    width / photo.width,
    height / photo.height,
  );
  const wide = photo.width * scale;
  const high = photo.height * scale;
  surface.drawImage(photo, (width - wide) / 2, (height - high) / 2, wide, high);
  photo.close();
  return canvas.toDataURL("image/jpeg", 0.9);
}
