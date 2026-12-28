"use client";

import { useSyncExternalStore } from "react";
import { readPersistedSupabaseBrowserSession, supabase } from "./supabase";

const listeners = new Set<() => void>();
let user: string | null = null;

/**
 * Who is signed in on this device: an account, "" for nobody. The stored
 * session answers at once and also without a connection. Whether the server
 * still accepts it shows with the first request.
 */
export function signedInUser() {
  if (user === null) {
    user = readPersistedSupabaseBrowserSession().userId;
    supabase.auth.onAuthStateChange((_event, session) => {
      // A session that cannot be renewed without a connection has not ended.
      const next =
        session?.user.id || readPersistedSupabaseBrowserSession().userId;
      if (next === user) return;
      user = next;
      for (const listener of listeners) listener();
    });
  }
  return user;
}

export function watchSignedInUser(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The same for components; null until the page can ask the browser. */
export function useSignedInUser(): string | null {
  return useSyncExternalStore(watchSignedInUser, signedInUser, () => null);
}
