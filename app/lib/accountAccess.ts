"use client";

import { useSyncExternalStore } from "react";
import type { AccountCapabilities } from "./accountCapabilities";

/**
 * Who is using this tab and what their account may do. One check is shared by
 * every component on the page and survives moving between pages, so screens do
 * not flash a loading state again for something already known. The server
 * repeats every permission check; this only decides what to show.
 */
export type AccountAccess =
  | {
      status: "checking" | "signed-out" | "unavailable";
      userId: "";
      capabilities: null;
    }
  | { status: "ready"; userId: string; capabilities: AccountCapabilities };

const checking: AccountAccess = {
  status: "checking",
  userId: "",
  capabilities: null,
};
const listeners = new Set<() => void>();
let current: AccountAccess = checking;
let started = false;
let requestedUserId = "";

function publish(next: AccountAccess) {
  current = next;
  for (const listener of listeners) listener();
}

function reflectSession(userId: string) {
  if (!userId) {
    requestedUserId = "";
    if (current.status !== "signed-out") {
      publish({ status: "signed-out", userId: "", capabilities: null });
    }
    return;
  }
  // A refreshed token belongs to the same member: keep what is known.
  if (requestedUserId === userId) return;
  requestedUserId = userId;
  if (current.status === "ready") publish(checking);
  // Supabase holds its session lock while it reports a change, so the check
  // waits until that call has returned.
  window.setTimeout(() => void loadAccess(userId), 0);
}

async function loadAccess(userId: string) {
  const { loadAccountCapabilities } = await import("./accountCapabilities");
  const capabilities = await loadAccountCapabilities().catch(() => null);
  if (requestedUserId !== userId) return;
  if (capabilities) {
    publish({ status: "ready", userId, capabilities });
    return;
  }
  requestedUserId = "";
  publish({ status: "unavailable", userId: "", capabilities: null });
}

async function start() {
  try {
    const { supabase } = await import("./supabase");
    supabase.auth.onAuthStateChange((_event, session) => {
      reflectSession(session?.user?.id || "");
    });
  } catch {
    started = false;
    publish({ status: "unavailable", userId: "", capabilities: null });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void start();
  }
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Asks the server again, for example after a change of the account type. What
 * is known about the same member stays in place until the answer arrives.
 */
export async function refreshAccountAccess() {
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id || "";
  if (current.status !== "ready" || current.userId !== userId) {
    requestedUserId = "";
    reflectSession(userId);
    return;
  }
  const { loadAccountCapabilities } = await import("./accountCapabilities");
  const capabilities = await loadAccountCapabilities().catch(() => null);
  if (capabilities && requestedUserId === userId) {
    publish({ status: "ready", userId, capabilities });
  }
}

export function useAccountAccess() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => checking,
  );
}
