"use client";

import { useSyncExternalStore } from "react";
import { askApp, isInApp, type AppAddress } from "./appShell";
import { isInstalledApp, isIPhoneOrIPad } from "./deviceKind";
import type { Language } from "./languages";
import { readLanguage } from "./languageStore";
import { memberApi, MemberApiError } from "./memberApi";
import { pushDeviceAddress } from "./notifications";
import { chooseOwnDevice } from "./ownDevice";
import { supabase } from "./supabase";
import { resolveWebSessionId } from "./webSessionInactivity";

/**
 * Notifications on this phone or computer while BlueDeck is closed. The
 * browser gets them from its own push service, the app on an iPhone from
 * Apple. They end when the member signs out here or switches them off, and
 * come back with the next login.
 */
export type DevicePushState =
  | "checking"
  | "on"
  | "off"
  /** Refused by the member, or in the settings of the browser or phone. */
  | "blocked"
  /** An iPhone allows it only for an app on its home screen. */
  | "needs-install"
  | "unsupported";

const notInTheApp = "Notifications cannot be switched on in the app yet.";

const listeners = new Set<() => void>();
let state: DevicePushState = "checking";
let member = "";

function publish(next: DevicePushState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The header keeps this up to date on every page of a member. */
export function useDevicePush() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => "checking" as const,
  );
}

/** Once the member is known, and after a change of the language. */
export async function keepDevicePush(userId: string) {
  member = userId;
  let next: DevicePushState;
  try {
    next = await upToDate(userId);
  } catch {
    // Without a connection nothing has changed on this device.
    next = readKept()?.user === userId ? "on" : "off";
  }
  if (member === userId) publish(next);
}

async function upToDate(userId: string): Promise<DevicePushState> {
  const receiver = findReceiver();
  if (typeof receiver === "string") return receiver;
  const kept = readKept();
  const permission = await receiver.permission();
  if (kept?.user !== userId || permission !== "granted") {
    // What was meant for somebody else must not appear here any more.
    await receiver.end();
    forgetKept();
    return permission === "denied" ? "blocked" : "off";
  }
  const current = (await receiver.current()) || (await receiver.begin());
  if (
    kept.address !== current.address ||
    kept.language !== readLanguage() ||
    kept.session !== (await sessionId()) ||
    Date.now() - kept.at > oneDay
  ) {
    await register(userId, current);
  }
  return "on";
}

/** Has to be called while a tap is being answered: the browser asks then. */
export async function turnOnDevicePush() {
  const receiver = findReceiver();
  if (typeof receiver === "string") return state;
  const answer = await receiver.ask();
  if (answer === "granted") {
    await register(member, await receiver.begin());
    // Signing out would end the notifications with it.
    chooseOwnDevice(true);
    publish("on");
  } else {
    publish(answer === "denied" ? "blocked" : "off");
  }
  return state;
}

export async function turnOffDevicePush() {
  await memberApi(pushDeviceAddress, { method: "DELETE" });
  forgetKept();
  publish("off");
  const receiver = findReceiver();
  if (typeof receiver !== "string") await receiver.end();
}

/** What takes the notifications in on this device. */
type Receiver = {
  /** What the member has decided so far. */
  permission(): Promise<NotificationPermission>;
  /** Asks the member, should they not have been asked yet. */
  ask(): Promise<NotificationPermission>;
  /** Where it takes them in at the moment. */
  current(): Promise<AppAddress | null>;
  begin(): Promise<AppAddress>;
  end(): Promise<void>;
};

function findReceiver(): Receiver | "needs-install" | "unsupported" {
  if (isInApp()) return theApp;
  if (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  ) {
    return theBrowser;
  }
  return isIPhoneOrIPad() && !isInstalledApp()
    ? "needs-install"
    : "unsupported";
}

/** An iPhone that has just been switched on can take minutes to answer. */
const patience = 5_000;

const theApp: Receiver = {
  permission: () => inTime(askApp("permission", { first: false }), patience),
  async ask() {
    // An iPhone asks once and never again, so everything has to be in place.
    const { app } = await memberApi<{ app: boolean }>(pushDeviceAddress);
    if (!app)
      throw new MemberApiError(notInTheApp, 503, "app_push_unavailable");
    return askApp("permission", { first: true });
  },
  current: () => askApp("address"),
  begin: () => askApp("address"),
  end: async () => void (await inTime(askApp("forget"), patience)),
};

const theBrowser: Receiver = {
  permission: async () => Notification.permission,
  ask: () => Notification.requestPermission(),
  async current() {
    const subscription = await findSubscription();
    return subscription ? addressOf(subscription) : null;
  },
  begin: async () => addressOf(await subscribeBrowser()),
  async end() {
    await (await findSubscription())?.unsubscribe();
  },
};

async function findSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return registration?.pushManager.getSubscription();
}

function addressOf(subscription: PushSubscription): AppAddress {
  const { endpoint = "", keys } = subscription.toJSON();
  return {
    address: endpoint,
    p256dh: keys?.p256dh || "",
    auth: keys?.auth || "",
  };
}

async function subscribeBrowser() {
  const { key } = await memberApi<{ key: string }>(pushDeviceAddress);
  const applicationServerKey = bytes(key);
  // On a first visit the service worker may still be on its way.
  const { pushManager } = await inTime(navigator.serviceWorker.ready, 15_000);
  const existing = await pushManager.getSubscription();
  if (existing) {
    const used = new Uint8Array(existing.options.applicationServerKey || []);
    if (used.join() === applicationServerKey.join()) return existing;
    await existing.unsubscribe();
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

/** Nobody waits for ever for the browser or the phone. */
async function inTime<Answer>(answer: Promise<Answer>, most: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no_answer")), most);
  });
  try {
    return await Promise.race([answer, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

async function register(user: string, device: AppAddress) {
  const language = readLanguage();
  await memberApi(pushDeviceAddress, {
    method: "PUT",
    body: { ...device, language },
  });
  keep({
    user,
    address: device.address,
    language,
    session: await sessionId(),
    at: Date.now(),
  });
}

async function sessionId() {
  const { data } = await supabase.auth.getSession();
  return resolveWebSessionId(data.session?.access_token || "");
}

function bytes(base64url: string) {
  const text = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (letter) => letter.charCodeAt(0));
}

// Remembered on this device: who wants notifications here, and what the server
// was told last.

type Kept = {
  user: string;
  address: string;
  language: Language;
  session: string;
  at: number;
};

const keptUnder = "bluedeck.push";
const oneDay = 24 * 60 * 60 * 1_000;

function readKept() {
  try {
    const kept = window.localStorage.getItem(keptUnder);
    return kept ? (JSON.parse(kept) as Kept) : null;
  } catch {
    return null;
  }
}

function keep(kept: Kept) {
  try {
    window.localStorage.setItem(keptUnder, JSON.stringify(kept));
  } catch {
    // Works until the next login; the settings then say that it is off.
  }
}

function forgetKept() {
  try {
    window.localStorage.removeItem(keptUnder);
  } catch {
    // Nothing was kept either.
  }
}
