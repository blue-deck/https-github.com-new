"use client";

import { useSearchParams } from "next/navigation";
import { localDay } from "./checklists";

/**
 * The month a page shows, as it stands in its address: ?month=2027-01. The
 * month of today needs no mark there.
 */
export function useMonth(address: string) {
  const asked = useSearchParams().get("month") || "";
  const current = localDay().slice(0, 7);
  const month =
    /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) && asked <= current
      ? asked
      : current;
  return {
    month,
    current,
    show: (next: string) =>
      window.history.replaceState(
        null,
        "",
        next === current ? address : `${address}?month=${next}`,
      ),
  };
}
