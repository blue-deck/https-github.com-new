"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  isAuthServiceFailure,
  isExpiredAuthSession,
} from "./authSessionErrors";
import { noteBrowserProblem } from "./browserErrors";
import {
  forgetAnswer,
  forgetAnswers,
  keepAnswer,
  keptAnswer,
} from "./deviceCopies";
import { isMemberPage } from "./memberPages";
import { whileSaving } from "./saving";
import { signedInUser, watchSignedInUser } from "./signedInUser";
import { keepingNextPage } from "./signIn";
import { errorPlace } from "./siteErrors";
import { readPersistedSupabaseBrowserSession, supabase } from "./supabase";

/** A refused request, with a text the member can read. */
export class MemberApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "MemberApiError";
  }
}

export const connectionProblem =
  "BlueDeck could not be reached. Check your connection and try again.";
export const anotherAccount =
  "Another account is logged in on this device now. Please reload the page.";

type MemberRequest = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** How long to wait for the answer; for what takes the server longer. */
  seconds?: number;
};

// On a bad connection somebody is told, not kept waiting for ever.
const usualSeconds = 30;
const uploadSeconds = 300;

// An invitation link also opens without a session; it then tells less.
const openAddresses = ["/api/crew-invitations/"];

function answersEveryone(path: string) {
  return openAddresses.some((address) => path.startsWith(address));
}

/** Calls one of BlueDeck's own addresses as the signed-in member. */
export function memberApi<T>(
  path: string,
  request: MemberRequest = {},
): Promise<T> {
  const reads = !request.method || request.method === "GET";
  const answer = call<T>(path, request, reads);
  return reads ? answer : whileSaving(answer);
}

async function call<T>(
  path: string,
  request: MemberRequest,
  reads: boolean,
): Promise<T> {
  const {
    data: { session },
    error: sessionProblem,
  } = await openSession();
  if (!session && !(reads && answersEveryone(path))) {
    // Without a connection a session cannot be renewed, but it has not ended.
    if (sessionProblem && !isExpiredAuthSession(sessionProblem)) {
      throw connectionLost();
    }
    return sessionEnded(reads);
  }
  // Somebody else has just logged in in another window, and this page is about
  // to be loaded anew. What it asks for belongs to the account before.
  const account = signedInUser();
  if (session && account && session.user.id !== account) {
    throw new MemberApiError(anotherAccount, 409, "another_account");
  }

  let { status, payload } = await ask(path, request, session?.access_token);
  if (status === 401 && session) {
    // A device with a wrong clock does not notice that its pass ran out. Only
    // a session that cannot be renewed has really ended.
    const token = await renewedToken();
    if (token) ({ status, payload } = await ask(path, request, token));
  }
  if (status === 401) return sessionEnded(reads);

  // BlueDeck writes down its own failures. This one comes from the hosting: the
  // program took too long, or could not even begin.
  if (status >= 500 && !isRecord(payload)) {
    noteBrowserProblem(
      `${request.method || "GET"} ${errorPlace(path)} answered ${status}`,
    );
  }
  const result = isRecord(payload) ? payload : {};
  if (status >= 400 || result.ok === false) {
    throw new MemberApiError(
      typeof result.error === "string" ? result.error : connectionProblem,
      status,
      typeof result.code === "string" ? result.code : "",
    );
  }
  // Every answer is an object; anything else was cut off on its way.
  if (!isRecord(payload)) throw connectionLost();
  return payload as T;
}

/**
 * The session, renewed if its pass has run out. That takes a connection:
 * without one nobody waits for it.
 */
async function openSession() {
  const { expiresAt } = readPersistedSupabaseBrowserSession();
  if (isOffline() && expiresAt && expiresAt < Date.now() + 90_000) {
    throw connectionLost();
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(connectionLost()), usualSeconds * 1_000);
  });
  try {
    return await Promise.race([supabase.auth.getSession(), tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the device knows for sure; a bad connection still counts as one. */
function isOffline() {
  return navigator.onLine === false;
}

let renewing: ReturnType<typeof supabase.auth.refreshSession> | null = null;

/** One renewal answers everything that was refused at the same moment. */
async function renewedToken() {
  renewing ??= supabase.auth.refreshSession().finally(() => {
    renewing = null;
  });
  const { data, error } = await renewing;
  if (isAuthServiceFailure(error)) throw connectionLost();
  return data.session?.access_token;
}

async function ask(
  path: string,
  { method = "GET", body, seconds }: MemberRequest,
  token: string | undefined,
) {
  // Forms with a file are sent as they are; everything else is JSON.
  const form = body instanceof FormData ? body : null;
  const waiting = new AbortController();
  const timer = setTimeout(
    () => waiting.abort(),
    (seconds || (form ? uploadSeconds : usualSeconds)) * 1_000,
  );
  try {
    const response = await fetch(path, {
      method,
      cache: "no-store",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(form || body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: form || (body === undefined ? undefined : JSON.stringify(body)),
      signal: waiting.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    return { status: response.status, payload };
  } catch {
    throw connectionLost();
  } finally {
    clearTimeout(timer);
  }
}

export function memberApiMessage(error: unknown) {
  return error instanceof MemberApiError ? error.message : connectionProblem;
}

/**
 * True when BlueDeck said no, so nothing was changed. After a lost connection
 * or a failure on the server nobody knows whether the change was made.
 */
export function wasRefused(error: unknown): error is MemberApiError {
  return (
    error instanceof MemberApiError && error.status >= 400 && error.status < 500
  );
}

function connectionLost() {
  return new MemberApiError(connectionProblem, 0, "offline");
}

/**
 * Whoever wants to do something, or is on a page of their own, signs in again.
 * A page that everybody can open stays: it was only looking for news.
 */
function sessionEnded(reads: boolean): never {
  if (!reads || isMemberPage(window.location.pathname)) askToLogIn();
  throw new MemberApiError("Login session is required.", 401, "login_required");
}

/** Leads to the login, and from there back to this page. */
export function askToLogIn() {
  const { pathname, search, hash } = window.location;
  window.location.replace(
    keepingNextPage("/login", `${pathname}${search}${hash}`),
  );
}

// What was loaded stays in memory: a page that is opened again shows the last
// known state at once and brings it up to date behind the scenes. On the
// member's own device it also outlasts the visit (see deviceCopies.ts).

type Entry = {
  data: unknown;
  error: MemberApiError | null;
  loading: boolean;
  /** When the server gave this answer. */
  loadedAt: number;
  /** From an earlier visit, and the server has not confirmed it yet. */
  old: boolean;
};

const nothing: Entry = {
  data: undefined,
  error: null,
  loading: true,
  loadedAt: 0,
  old: false,
};
const freshMilliseconds = 3_000;
/** On a slow connection nobody looks at an empty page longer than this. */
const patience = 5_000;
const entries = new Map<string, Entry>();
const requests = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();
let nextRequest = 1;

function write(path: string, change: Partial<Entry>) {
  entries.set(path, { ...(entries.get(path) || nothing), ...change });
  for (const listener of listeners.get(path) || []) listener();
  for (const listener of screenListeners) listener();
}

async function load(path: string) {
  watchAccount();
  const account = signedInUser();
  const request = nextRequest++;
  requests.set(path, request);
  write(path, { loading: true });

  // An older answer never replaces a newer one.
  const isLatest = () => requests.get(path) === request;
  const recall = async () => {
    const kept = await keptAnswer(account, path).catch(() => null);
    if (!kept || !isLatest() || entries.get(path)?.data !== undefined) return;
    write(path, { data: kept.data, loadedAt: kept.at, old: true });
  };
  const waiting = setTimeout(() => void recall(), isOffline() ? 0 : patience);

  let change: Partial<Entry>;
  try {
    const data = await memberApi(path);
    change = { data, error: null, loadedAt: Date.now(), old: false };
  } catch (problem) {
    const error =
      problem instanceof MemberApiError ? problem : connectionLost();
    change = { error };
    if ([403, 404, 410].includes(error.status)) {
      // It is gone, or not for this member any more.
      void forgetAnswer(account, path).catch(() => {});
      if (entries.get(path)?.old) change.data = undefined;
    } else {
      await recall();
    }
  } finally {
    clearTimeout(waiting);
  }
  if (!isLatest()) return;
  requests.delete(path);
  write(path, { ...change, loading: false });
  if (change.loadedAt && !answersEveryone(path)) {
    void keepAnswer(account, path, change.data).catch(() => {});
  }
}

/**
 * A page broke. Maybe over something that an older BlueDeck has kept on this
 * device: the next attempt begins without it.
 */
export async function forgetOldAnswers() {
  for (const [path, { old }] of [...entries]) if (old) entries.delete(path);
  await forgetAnswers();
}

let watching = false;

/** Another account must never see what the previous one had open. */
function watchAccount() {
  if (watching) return;
  watching = true;
  watchSignedInUser(() => {
    requests.clear();
    for (const path of [...entries.keys()]) {
      entries.delete(path);
      const open = listeners.get(path);
      for (const listener of open || []) listener();
      if (open?.size && (signedInUser() || answersEveryone(path))) {
        void load(path);
      }
    }
  });
}

export type MemberData<T> = {
  data: T | undefined;
  /** Set when the last attempt failed; `data` then holds the older state. */
  error: MemberApiError | null;
  /** True until there is something to show. */
  loading: boolean;
  /** From an earlier visit, while the server has not confirmed it. */
  old: boolean;
  reload: () => Promise<void>;
  /** Shows a change at once; the next load confirms it. */
  change: (update: (current: T) => T) => void;
};

/** Loads an address, shares it between components and keeps it up to date. */
export function useMemberData<T>(
  path: string | null,
  {
    refreshSeconds = 0,
    freshSeconds = 0,
    confirmed = false,
  }: {
    /** Asks again as long as the page is open. */
    refreshSeconds?: number;
    /** For what hardly ever changes: does not ask again before this time. */
    freshSeconds?: number;
    /** For a form that sends everything back: never begins with old values. */
    confirmed?: boolean;
  } = {},
): MemberData<T> {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!path) return () => {};
      const set = listeners.get(path) || new Set();
      set.add(listener);
      listeners.set(path, set);
      return () => {
        set.delete(listener);
      };
    },
    [path],
  );
  const entry = useSyncExternalStore(
    subscribe,
    () => (path && entries.get(path)) || nothing,
    () => nothing,
  );

  useEffect(() => {
    if (!path) return;
    const loadIfOlderThan = (milliseconds: number) => {
      const { loadedAt, old, error } = entries.get(path) || nothing;
      // What the server has not confirmed is never new enough.
      const age = old || error ? Infinity : Date.now() - loadedAt;
      if (!requests.has(path) && age >= milliseconds) void load(path);
    };
    const fresh = freshSeconds * 1_000;
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      loadIfOlderThan(Math.max(20_000, fresh));
    };

    loadIfOlderThan(Math.max(freshMilliseconds, fresh));
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", onReturn);
    const timer = refreshSeconds
      ? window.setInterval(() => {
          if (document.visibilityState === "visible") loadIfOlderThan(0);
        }, refreshSeconds * 1_000)
      : 0;
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", onReturn);
      window.clearInterval(timer);
    };
  }, [path, refreshSeconds, freshSeconds]);

  const reload = useCallback(
    () => (path ? load(path) : Promise.resolve()),
    [path],
  );
  const change = useCallback(
    (update: (current: T) => T) => {
      if (path) changeMemberData(path, update);
    },
    [path],
  );

  const data = confirmed && entry.old ? undefined : entry.data;
  return {
    data: data as T | undefined,
    error: entry.error,
    loading: data === undefined && !entry.error,
    old: entry.old,
    reload,
    change,
  };
}

/** Shows a change at once; the next load confirms it. */
export function changeMemberData<T>(path: string, update: (current: T) => T) {
  const current = entries.get(path)?.data;
  if (current === undefined) return;
  // An answer that is already on its way does not know this change yet.
  requests.delete(path);
  write(path, { data: update(current as T), loading: false });
}

const screenListeners = new Set<() => void>();

function watchScreen(listener: () => void) {
  screenListeners.add(listener);
  return () => {
    screenListeners.delete(listener);
  };
}

function oldestOnScreen(which: (entry: Entry) => boolean) {
  let oldest = 0;
  for (const [path, open] of listeners) {
    const entry = entries.get(path);
    if (!open.size || !entry?.loadedAt || !which(entry)) continue;
    if (!oldest || entry.loadedAt < oldest) oldest = entry.loadedAt;
  }
  return oldest;
}

/** How old the screen is; 0 when nothing was loaded for it. */
export function useAgeOfScreen() {
  const all = useSyncExternalStore(
    watchScreen,
    () => oldestOnScreen(() => true),
    () => 0,
  );
  const unconfirmed = useSyncExternalStore(
    watchScreen,
    () => oldestOnScreen(({ old }) => old),
    () => 0,
  );
  const broken = useSyncExternalStore(
    watchScreen,
    () => oldestOnScreen(({ old, error }) => old && isFault(error)) > 0,
    () => false,
  );
  return {
    loadedAt: all,
    unconfirmedSince: unconfirmed,
    /** It is not the connection: BlueDeck answers, but not as it should. */
    isFault: broken,
  };
}

function isFault(error: MemberApiError | null) {
  return error !== null && error.status >= 500;
}

/** Something has happened elsewhere: loads again what is on the screen. */
export function reloadShownData() {
  for (const [path, open] of listeners) if (open.size) void load(path);
}

/** Asks again for what the server has not confirmed yet. */
export function confirmShownData() {
  if (document.visibilityState !== "visible") return;
  for (const [path, open] of listeners) {
    const waits = entries.get(path)?.old && !requests.has(path);
    if (open.size && waits) void load(path);
  }
}

/** After a change: brings everything below these addresses up to date. */
export function refreshMemberData(...addresses: string[]) {
  for (const path of [...entries.keys()]) {
    if (!addresses.some((address) => path.startsWith(address))) continue;
    if (listeners.get(path)?.size) void load(path);
    else entries.delete(path);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
