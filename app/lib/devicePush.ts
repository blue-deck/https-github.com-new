"use client";

import { useSyncExternalStore } from "react";
import type { Language } from "./i18n";
import { readLanguage } from "./languageStore";
import { memberApi } from "./memberApi";
import { pushDeviceAddress } from "./notifications";
import { chooseOwnDevice } from "./ownDevice";
import { supabase } from "./supabase";
import { resolveWebSessionId } from "./webSessionInactivity";

/**
 * Notifications on this phone or computer while BlueDeck is closed. The
 * browser gets them from its own push service. They end when the member signs
 * out here or switches them off, and come back with the next login.
 */
export type DevicePushState =
  | "checking"
  | "on"
  | "off"
  /** Refused in the settings of the browser or the phone. */
  | "blocked"
  /** An iPhone allows it only for an app on its home screen. */
  | "needs-install"
  | "unsupported";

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
  const obstacle = findObstacle();
  if (obstacle && obstacle !== "blocked") return obstacle;
  const kept = readKept();
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (kept?.user !== userId || Notification.permission !== "granted") {
    // What was meant for somebody else must not appear here any more.
    await subscription?.unsubscribe();
    forgetKept();
    return obstacle || "off";
  }
  const current = subscription || (await subscribeBrowser());
  if (
    kept.address !== current.endpoint ||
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
  const answer = await Notification.requestPermission();
  if (answer === "granted") {
    await register(member, await subscribeBrowser());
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
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  await subscription?.unsubscribe();
}

function findObstacle(): "blocked" | "needs-install" | "unsupported" | null {
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    const apple =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      // An iPad says that it is a Mac.
      (navigator.userAgent.includes("Macintosh") &&
        navigator.maxTouchPoints > 1);
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    return apple && !installed ? "needs-install" : "unsupported";
  }
  return Notification.permission === "denied" ? "blocked" : null;
}

async function subscribeBrowser() {
  const { key } = await memberApi<{ key: string }>(pushDeviceAddress);
  const applicationServerKey = bytes(key);
  const { pushManager } = await workerReady();
  const existing = await pushManager.getSubscription();
  if (existing) {
    const used = new Uint8Array(existing.options.applicationServerKey || []);
    if (used.join() === applicationServerKey.join()) return existing;
    await existing.unsubscribe();
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

/** On a first visit the service worker may still be on its way. */
async function workerReady() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no_service_worker")), 15_000);
  });
  try {
    return await Promise.race([navigator.serviceWorker.ready, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

async function register(user: string, subscription: PushSubscription) {
  const { endpoint: address = "", keys } = subscription.toJSON();
  const language = readLanguage();
  await memberApi(pushDeviceAddress, {
    method: "PUT",
    body: { address, p256dh: keys?.p256dh, auth: keys?.auth, language },
  });
  keep({
    user,
    address,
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
