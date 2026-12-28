"use client";

import { usePathname } from "next/navigation";
import { sitePath } from "./languageAddresses";

/** Instead of `usePathname`, which knows two addresses for the same page. */
export function useSitePath() {
  return sitePath(usePathname());
}
