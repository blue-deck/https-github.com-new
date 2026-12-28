import sharp from "sharp";
import { loadModule } from "./loadModule.mjs";

const { openPhotoLink } = loadModule("app/lib/photoLinksServer.ts");

/** What the link of a photo means to the server that has made it. */
export const meaningOf = (link) =>
  openPhotoLink(link.replace("/api/photos/", "").split("?")[0]);

/** The file a link shows, as "place/path". */
export function fileBehind(link) {
  const photo = meaningOf(link);
  return photo && `${photo.bucket}/${photo.path}`;
}

/** For how many hours from now a link works. */
export const hoursOf = (link) =>
  (meaningOf(link).until * 1_000 - Date.now()) / 3_600_000;

/** A photo of one colour. */
export const picture = (width, height) =>
  sharp({
    create: { width, height, channels: 3, background: "#205070" },
  });
