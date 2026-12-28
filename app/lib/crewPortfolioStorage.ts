import type { SupabaseClient } from "@supabase/supabase-js";
import { parsePrivateStorageReference } from "./privateStorageUrls";

export const crewPortfolioBucket = "crew-portfolio";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeCrewPortfolioStoragePath(
  value: unknown,
  ownerIds: readonly unknown[],
  configuredSupabaseUrl: string,
) {
  const parsed = parsePrivateStorageReference(
    {
      value,
      defaultBucket: crewPortfolioBucket,
      allowedBuckets: [crewPortfolioBucket],
    },
    configuredSupabaseUrl,
  );
  if (!parsed) return null;

  const [ownerSegment] = parsed.path.split("/");
  if (!uuidPattern.test(ownerSegment)) return null;

  const allowedOwners = new Set(
    ownerIds
      .filter((ownerId): ownerId is string => typeof ownerId === "string")
      .map((ownerId) => ownerId.trim().toLowerCase())
      .filter((ownerId) => uuidPattern.test(ownerId)),
  );
  if (
    allowedOwners.size > 0 &&
    !allowedOwners.has(ownerSegment.toLowerCase())
  ) {
    return null;
  }

  return parsed.path;
}

/**
 * A temporary link to one's own photo, made in the browser with one's own
 * rights. The server makes its links in signedLinksServer.ts.
 */
export async function signCrewPortfolioReference(
  client: SupabaseClient,
  value: unknown,
  ownerIds: readonly unknown[],
  configuredSupabaseUrl: string,
) {
  const path = normalizeCrewPortfolioStoragePath(
    value,
    ownerIds,
    configuredSupabaseUrl,
  );
  if (!path) return "";
  try {
    const { data } = await client.storage
      .from(crewPortfolioBucket)
      .createSignedUrl(path, 60 * 60);
    return data?.signedUrl || "";
  } catch {
    // Never fall back to a permanent address: these photos are not public.
    return "";
  }
}
