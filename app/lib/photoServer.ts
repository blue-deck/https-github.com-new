import "server-only";

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import type { LinkedPhoto } from "./photoLinksServer";
import type { PhotoSize } from "./photoSizes";
import { resolveSupabaseUrl } from "./supabaseConfig";

/** The file is gone, or it is no photo. */
export class NoPhotoError extends Error {}

const patienceSeconds = 12;
const maximumPixels = 100_000_000;

const sizes: Record<
  PhotoSize,
  { edge: number; square: boolean; quality: number }
> = {
  small: { edge: 256, square: true, quality: 78 },
  medium: { edge: 960, square: false, quality: 78 },
  large: { edge: 1920, square: false, quality: 82 },
};

export async function loadPhoto({ bucket, path }: LinkedPhoto) {
  const storage = createClient(
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).storage;
  const { data, error } = await storage
    .from(bucket)
    .download(
      path,
      {},
      { signal: AbortSignal.timeout(patienceSeconds * 1000) },
    );
  if (error) {
    const status = Number((error as { status?: number }).status);
    if (status === 400 || status === 404) throw new NoPhotoError();
    throw error;
  }
  return new Uint8Array(await data.arrayBuffer());
}

/**
 * The photo as WebP in this size. What a camera hides inside a file, such as
 * the GPS position, is not in it, and it stands upright without that.
 */
export async function photoAs(size: PhotoSize, file: Uint8Array) {
  const { edge, square, quality } = sizes[size];
  try {
    return await sharp(file, {
      limitInputPixels: maximumPixels,
      failOn: "error",
      sequentialRead: true,
    })
      .rotate()
      .resize({
        width: edge,
        height: edge,
        fit: square ? "cover" : "inside",
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer();
  } catch {
    throw new NoPhotoError();
  }
}
