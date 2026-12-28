"use client";

import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { readPersistedSupabaseBrowserSession, supabase } from "./supabase";

const listeners = new Set<() => void>();
let user: string | null = null;

/**
 * Who is signed in on this device: an account, "" for nobody. The stored
 * session answers at once and also without a connection. Whether the server
 * still accepts it shows with the first request. As long as a page is open it
 * never changes from one account to another: then the page is loaded anew.
 */
export function signedInUser() {
  if (user === null) {
    let latest = readPersistedSupabaseBrowserSession().userId;
    user = latest;
    supabase.auth.onAuthStateChange((event, session) => {
      const before = latest;
      latest = userAfter(event, session);
      if (latest === before || latest === user) return;
      if (user && latest) {
        // Everything on this page belongs to the account before. What is still
        // written here must not end up in the new one. Who has something
        // unsaved is asked first, once, and can stay to copy it.
        window.location.reload();
        return;
      }
      user = latest;
      for (const listener of listeners) listener();
    });
  }
  return user;
}

function userAfter(event: AuthChangeEvent, session: Session | null) {
  // This news from another window can be here before the stored session is gone.
  if (event === "SIGNED_OUT") return "";
  // A session that cannot be renewed without a connection has not ended.
  return session?.user.id || readPersistedSupabaseBrowserSession().userId;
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
