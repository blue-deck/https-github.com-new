/** Where the site delivers photos; the link of one photo follows. */
export const photoAddress = "/api/photos/";

export const photoSizes = ["small", "medium", "large"] as const;

export type PhotoSize = (typeof photoSizes)[number];

/**
 * A photo in the size its place needs: small beside a name, medium in a grid
 * or on a card, large alone on the screen. A photo that was only just chosen on
 * this device stays as it is.
 */
export function photoInSize(link: string, size: PhotoSize) {
  return link.startsWith(photoAddress)
    ? `${link.split("?")[0]}?size=${size}`
    : link;
}
