import "server-only";

import { hkdfSync } from "node:crypto";

const known = new Map<string, { secret: string; key: Buffer }>();

/**
 * A key for one purpose, made of the secret the site has for its database
 * anyway. The key of one purpose says nothing about any other.
 */
export function serverKey(purpose: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!secret) return null;
  const made = known.get(purpose);
  if (made?.secret === secret) return made.key;
  const key = Buffer.from(hkdfSync("sha256", secret, "bluedeck", purpose, 32));
  known.set(purpose, { secret, key });
  return key;
}
