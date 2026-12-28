import { clearLegacySensitiveClientStorage } from "./clientStorageSecurity";
import { tidyCopies } from "./deviceCopies";
import { endDeviceNews } from "./deviceNews";
import { chooseOwnDevice, forgetOwnDevice } from "./ownDevice";
import {
  readPersistedSupabaseBrowserSession,
  requestSupabaseBrowserSessionRevocation,
  supabase,
  terminatePersistedSupabaseBrowserSession,
} from "./supabase";
import {
  createWebSessionLogoutMarker,
  parseWebSessionActivity,
  parseWebSessionLogoutMarker,
  resolveWebSessionId,
  WEB_SESSION_ACTIVITY_STORAGE_KEY,
  WEB_SESSION_IDLE_LOCK_STORAGE_KEY,
  WEB_SESSION_LOGOUT_EVENT,
  WEB_SESSION_LOGOUT_STORAGE_KEY,
  type WebSessionLogoutMarker,
} from "./webSessionInactivity";

/** Keeps the session of somebody who has just logged in on this device. */
export async function startWebBrowserSession(session: {
  accessToken: string;
  refreshToken: string;
  staySignedIn: boolean;
}) {
  const { error } = await supabase.auth.setSession({
    access_token: session.accessToken,
    refresh_token: session.refreshToken,
  });
  if (error) return false;
  try {
    // What the session before this one left behind.
    window.localStorage.removeItem(WEB_SESSION_ACTIVITY_STORAGE_KEY);
    window.localStorage.removeItem(WEB_SESSION_IDLE_LOCK_STORAGE_KEY);
    window.localStorage.removeItem(WEB_SESSION_LOGOUT_STORAGE_KEY);
  } catch {
    // The guard of the session keeps its own notes in memory.
  }
  chooseOwnDevice(session.staySignedIn);
  return true;
}

/** True while a session that was logged out has not been cleared away yet. */
export function storedSessionHasEnded() {
  const sessionId = resolveWebSessionId(
    readPersistedSupabaseBrowserSession().accessToken,
  );
  try {
    const marker = parseWebSessionLogoutMarker(
      window.localStorage.getItem(WEB_SESSION_LOGOUT_STORAGE_KEY),
    );
    return Boolean(sessionId && marker?.sessionId === sessionId);
  } catch {
    return false;
  }
}

/**
 * Terminates the current browser/PWA session and emits a session-bound marker
 * so every open BlueDeck tab follows it to the login screen. This deliberately
 * uses local scope; a future native-app session remains independent.
 */
export async function endWebBrowserSession(
  reason: WebSessionLogoutMarker["reason"],
  options: {
    accessToken?: string;
    refreshToken?: string;
    expectedSessionId?: string;
  } = {},
) {
  if (typeof window === "undefined") return false;

  const persistedSession = readPersistedSupabaseBrowserSession();
  const persistedSessionId = resolveWebSessionId(
    persistedSession.accessToken,
  );
  const expectedSessionId = options.expectedSessionId?.toLowerCase() || "";
  if (
    expectedSessionId &&
    persistedSessionId &&
    persistedSessionId !== expectedSessionId
  ) {
    clearLegacySensitiveClientStorage();
    requestSupabaseBrowserSessionRevocation(
      options.accessToken || "",
      options.refreshToken || "",
    );
    return false;
  }

  const accessToken = persistedSession.accessToken || options.accessToken || "";
  const refreshToken =
    persistedSession.refreshToken || options.refreshToken || "";
  let sessionId = resolveWebSessionId(accessToken);

  if (!sessionId) {
    try {
      sessionId =
        parseWebSessionActivity(
          window.localStorage.getItem(WEB_SESSION_ACTIVITY_STORAGE_KEY),
        )?.sessionId || "";
    } catch {
      sessionId = "";
    }
  }

  if (expectedSessionId && sessionId !== expectedSessionId) {
    clearLegacySensitiveClientStorage();
    requestSupabaseBrowserSessionRevocation(
      options.accessToken || "",
      options.refreshToken || "",
    );
    return false;
  }

  const marker = sessionId
    ? createWebSessionLogoutMarker(sessionId, reason, Date.now())
    : null;
  if (marker) {
    try {
      window.localStorage.setItem(
        WEB_SESSION_LOGOUT_STORAGE_KEY,
        JSON.stringify(marker),
      );
    } catch {
      // A privacy-mode tab can still end its own in-memory browser session.
    }
  }

  if (marker) {
    window.dispatchEvent(
      new CustomEvent(WEB_SESSION_LOGOUT_EVENT, { detail: marker }),
    );
  }
  clearLegacySensitiveClientStorage();
  forgetOwnDevice();
  const quiet = endDeviceNews();
  const ended = await terminatePersistedSupabaseBrowserSession(
    accessToken,
    refreshToken,
    sessionId,
  );
  await Promise.all([quiet, tidyCopies().catch(() => {})]);
  return ended;
}
