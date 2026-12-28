const maxStorageReferenceLength = 4_096;
const maxStoragePathLength = 1_024;
const storageUrlPrefixes = [
  "/storage/v1/object/public/",
  "/storage/v1/object/sign/",
  "/storage/v1/object/authenticated/",
];

export type PrivateStorageReference = {
  value: unknown;
  defaultBucket: string;
  allowedBuckets: readonly string[];
  expectedPathOwner?: string;
};

export type StoredFile = { bucket: string; path: string };

/**
 * Which file a record means, by its path or by an old address of the storage;
 * null when it is not one that this record may show.
 */
export function parsePrivateStorageReference(
  reference: PrivateStorageReference,
  configuredSupabaseUrl: string,
): StoredFile | null {
  if (typeof reference.value !== "string") return null;

  const value = reference.value.trim();
  if (!value || value.length > maxStorageReferenceLength) return null;

  let bucket = reference.defaultBucket;
  let path = value;

  try {
    const url = new URL(value);
    const expectedUrl = new URL(configuredSupabaseUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.protocol !== expectedUrl.protocol ||
      url.origin !== expectedUrl.origin ||
      url.username ||
      url.password
    ) {
      return null;
    }

    const prefix = storageUrlPrefixes.find((start) =>
      url.pathname.startsWith(start),
    );
    if (!prefix) return null;

    const storageReference = url.pathname.slice(prefix.length);
    const bucketSeparator = storageReference.indexOf("/");
    if (bucketSeparator < 1) return null;

    bucket = decodeStorageSegment(storageReference.slice(0, bucketSeparator));
    path = storageReference.slice(bucketSeparator + 1);
  } catch {
    path = value.split(/[?#]/, 1)[0] || "";
    path = path.replace(new RegExp(`^/?${escapeRegExp(bucket)}/`), "");
  }

  if (!reference.allowedBuckets.includes(bucket)) return null;

  const decodedPath = decodeStoragePath(path);
  if (
    !decodedPath ||
    decodedPath.length > maxStoragePathLength ||
    decodedPath.startsWith("/") ||
    decodedPath.includes("\\") ||
    decodedPath.includes("\0") ||
    decodedPath
      .split("/")
      .some((segment) => !segment || segment === "." || segment === "..")
  ) {
    return null;
  }

  const expectedOwner = reference.expectedPathOwner?.trim().toLowerCase();
  const [ownerSegment] = decodedPath.split("/");
  if (expectedOwner && ownerSegment.toLowerCase() !== expectedOwner) {
    return null;
  }

  return { bucket, path: decodedPath };
}

function decodeStoragePath(value: string) {
  try {
    return value
      .replace(/^\/+/, "")
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
  } catch {
    return "";
  }
}

function decodeStorageSegment(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
