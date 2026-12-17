"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

/** Pending employer access requests; stays 0 for everyone but administrators. */
export function usePendingEmployerRequests(isAdmin: boolean, refreshKey?: unknown) {
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (!isAdmin) {
      setPending(0);
      return;
    }
    const controller = new AbortController();

    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session || controller.signal.aborted) return;
        const response = await fetch("/api/admin/employer-access/summary", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${session.access_token}` },
          signal: controller.signal,
        });
        const result = await response.json().catch(() => null);
        if (!controller.signal.aborted && response.ok && Number.isSafeInteger(result?.pending)) {
          setPending(Math.max(0, result.pending));
        }
      } catch {
        // The counter is a hint; the review queue itself reports load errors.
      }
    })();

    return () => controller.abort();
  }, [isAdmin, refreshKey]);

  return pending;
}

export function pendingEmployerRequestsLabel(count: number, language: "en" | "tr") {
  return language === "tr" ? `${count} bekleyen istek` : `${count} pending`;
}
