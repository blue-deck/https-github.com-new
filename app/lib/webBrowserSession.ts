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

type NewSession = { accessToken: string; refreshToken: string };

/** Whether a login has begun here, or why not. */
type Beginning = "started" | "unreachable" | "not_kept";

const patience = 20_000;
const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** Keeps the session of somebody who has just logged in on this device. */
export async function startWebBrowserSession(
  session: NewSession & { staySignedIn: boolean },
): Promise<Beginning> {
  // Comes first: on a slow line the session can still begin after this page
  // has stopped waiting for it.
  chooseOwnDevice(session.staySignedIn);
  const beginning = await beginSession(session);
  if (beginning === "started") {
    try {
      // What the session before this one left behind.
      window.localStorage.removeItem(WEB_SESSION_ACTIVITY_STORAGE_KEY);
      window.localStorage.removeItem(WEB_SESSION_IDLE_LOCK_STORAGE_KEY);
      window.localStorage.removeItem(WEB_SESSION_LOGOUT_STORAGE_KEY);
    } catch {
      // The guard of the session keeps its own notes in memory.
    }
  }
  if (beginning === "not_kept") {
    // A session that is lost with this page is of no use to anybody.
    void supabase.auth.signOut({ scope: "local" }).catch(() => {});
  }
  return beginning;
}

async function beginSession(session: NewSession): Promise<Beginning> {
  const until = Date.now() + patience;
  const outcome = await Promise.race([
    supabase.auth
      .setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      })
      .then(
        ({ error }) => (error ? "unreachable" : "given"),
        (error) => (isStorageFull(error) ? "not_kept" : "interrupted"),
      ),
    pause(patience).then(() => "unreachable" as const),
  ]);
  if (outcome === "unreachable" || outcome === "not_kept") return outcome;

  const isKept = () =>
    resolveWebSessionId(readPersistedSupabaseBrowserSession().accessToken) ===
    resolveWebSessionId(session.accessToken);
  // On a slow line another window of BlueDeck can push in between. The session
  // then begins a moment later.
  while (outcome === "interrupted" && !isKept() && Date.now() < until) {
    await pause(250);
  }
  if (isKept()) return "started";
  // Some browsers accept everything and keep nothing.
  return outcome === "given" ? "not_kept" : "unreachable";
}

function isStorageFull(error: unknown) {
  return (
    error instanceof DOMException &&
    ["QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"].includes(error.name)
  );
}

/**
 * True when the browser keeps a login that also holds for the next page. One
 * that was just ended can still be there for a moment.
 */
export function hasLastingSession() {
  const sessionId = resolveWebSessionId(
    readPersistedSupabaseBrowserSession().accessToken,
  );
  if (!sessionId) return false;
  try {
    const marker = parseWebSessionLogoutMarker(
      window.localStorage.getItem(WEB_SESSION_LOGOUT_STORAGE_KEY),
    );
    return marker?.sessionId !== sessionId;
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
