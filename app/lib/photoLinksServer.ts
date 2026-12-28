import "server-only";

import { createCipheriv, createDecipheriv, createHmac } from "node:crypto";
import { photoAddress } from "./photoSizes";
import { safeOwnedPublicMediaUrl } from "./publicCrewSafety";
import { serverKey } from "./serverKeys";

/** Where photos are kept. None of these places is public. */
const photoBuckets = ["crew-portfolio", "task-photos", "yacht-photos"] as const;

export type PhotoBucket = (typeof photoBuckets)[number];

export type LinkedPhoto = {
  bucket: PhotoBucket;
  path: string;
  /** True when every visitor may see it, such as a photo in Find Crew. */
  open: boolean;
  /** When the link ends, in seconds since 1970. */
  until: number;
};

// A photo keeps its link for this long, so that a browser loads it once.
const usualStretch = 12 * 60 * 60;
const briefStretch = 60 * 60;
const algorithm = "aes-256-gcm";
const sealKey = () => serverKey("photo links: seal");
const nonceKey = () => serverKey("photo links: nonce");
const nonceBytes = 12;
const tagBytes = 16;

type LinkOptions = {
  /** Every visitor may see the photo. */
  open?: boolean;
  /** The right to see it can end any time: this link ends in an hour or two. */
  brief?: boolean;
};

/**
 * A link that shows one photo to whoever was given it, for half a day to a
 * day. It says nothing about the file or its owner, and nobody can make one or
 * change it: the server seals what it means with a key of its own.
 */
export function photoLink(
  bucket: PhotoBucket,
  path: string | null | undefined,
  { open = false, brief = false }: LinkOptions = {},
) {
  const [key, forNonce] = [sealKey(), nonceKey()];
  if (!path || !key || !forNonce) return "";
  const stretch = brief ? briefStretch : usualStretch;
  const until = (Math.floor(Date.now() / 1_000 / stretch) + 2) * stretch;
  const meaning = JSON.stringify([
    photoBuckets.indexOf(bucket),
    path,
    open ? 1 : 0,
    until,
  ]);
  // The nonce comes from what is sealed: the same photo gets the same link,
  // and no other content ever gets this nonce.
  const nonce = createHmac("sha256", forNonce)
    .update(meaning)
    .digest()
    .subarray(0, nonceBytes);
  const seal = createCipheriv(algorithm, key, nonce);
  const link = Buffer.concat([
    nonce,
    seal.update(meaning, "utf8"),
    seal.final(),
    seal.getAuthTag(),
  ]);
  return photoAddress + link.toString("base64url");
}

/** A link to a photo in the folder of one of these people; "" without one. */
export function crewPhotoLink(
  value: unknown,
  ownerIds: unknown[],
  options?: LinkOptions,
) {
  return photoLink(
    "crew-portfolio",
    safeOwnedPublicMediaUrl(value, ownerIds),
    options,
  );
}

/** What a link means, or null when it is not one of ours or has ended. */
export function openPhotoLink(link: string): LinkedPhoto | null {
  const key = sealKey();
  if (!key || !/^[\w-]{40,2000}$/.test(link)) return null;
  const sealed = Buffer.from(link, "base64url");
  try {
    const seal = createDecipheriv(
      algorithm,
      key,
      sealed.subarray(0, nonceBytes),
      { authTagLength: tagBytes },
    );
    seal.setAuthTag(sealed.subarray(-tagBytes));
    const meaning =
      seal.update(sealed.subarray(nonceBytes, -tagBytes), undefined, "utf8") +
      seal.final("utf8");
    const [bucket, path, open, until] = JSON.parse(meaning);
    if (until * 1_000 <= Date.now()) return null;
    return { bucket: photoBuckets[bucket], path, open: open === 1, until };
  } catch {
    return null;
  }
}
