// A photo that is sent together with a form. It passes through the site, and
// the hosting takes no more than 4.5 MB at once.

export const photoFileLimit = 4 * 1024 * 1024;

export const photoFileTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;
