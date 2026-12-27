export const BLUEDECK_SUPABASE_URL = "https://onftggrmmpvvwgxxzywo.supabase.co";

const knownWrongProjectRefs = ["onftgqrmmpvvwgxxzywo"];
const bluedeckSupabaseOrigin = new URL(BLUEDECK_SUPABASE_URL).origin;

export function resolveSupabaseUrl(url?: string) {
  const cleanUrl = url?.trim().replace(/\/$/, "");

  if (!cleanUrl) return BLUEDECK_SUPABASE_URL;

  const localDevelopmentUrl = resolveLocalDevelopmentUrl(cleanUrl);
  if (localDevelopmentUrl) return localDevelopmentUrl;

  if (knownWrongProjectRefs.some((projectRef) => cleanUrl.includes(projectRef))) {
    return BLUEDECK_SUPABASE_URL;
  }

  try {
    const parsedUrl = new URL(cleanUrl);
    if (
      parsedUrl.protocol === "https:" &&
      !parsedUrl.username &&
      !parsedUrl.password &&
      !parsedUrl.search &&
      !parsedUrl.hash &&
      (parsedUrl.pathname === "" || parsedUrl.pathname === "/") &&
      parsedUrl.origin === bluedeckSupabaseOrigin
    ) {
      return BLUEDECK_SUPABASE_URL;
    }
  } catch {
    // Fail closed to the reviewed BlueDeck project instead of forwarding a
    // service-role credential to an arbitrary deployment-configured origin.
  }

  return BLUEDECK_SUPABASE_URL;
}

/**
 * Lets `next dev` use a disposable backend on this computer. Production builds
 * compile NODE_ENV to "production", so a deployment always fails closed above.
 */
export function resolveLocalDevelopmentUrl(url?: string) {
  if (process.env.NODE_ENV !== "development" || !url) return "";

  try {
    const parsedUrl = new URL(url);
    const isLoopback =
      parsedUrl.hostname === "127.0.0.1" || parsedUrl.hostname === "localhost";
    return parsedUrl.protocol === "http:" &&
      isLoopback &&
      !parsedUrl.username &&
      !parsedUrl.password &&
      !parsedUrl.search &&
      !parsedUrl.hash &&
      parsedUrl.pathname === "/"
      ? parsedUrl.origin
      : "";
  } catch {
    return "";
  }
}
