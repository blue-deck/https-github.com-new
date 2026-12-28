"use client";

import { useState } from "react";
import { useSitePath } from "../../lib/useSitePath";

/** Whether a menu is open. It closes when another page is shown. */
export function useMenu() {
  const pathname = useSitePath();
  const [openOn, setOpenOn] = useState<string | null>(null);
  if (openOn !== null && openOn !== pathname) setOpenOn(null);
  return {
    isOpen: openOn === pathname,
    open: () => setOpenOn(pathname),
    close: () => setOpenOn(null),
  };
}
