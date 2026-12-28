"use client";

import { useLayoutEffect } from "react";
import { isMemberPage } from "../lib/memberPages";
import { useSignedInUser } from "../lib/signedInUser";
import { useSitePath } from "../lib/useSitePath";
import { PublicHeader } from "./PublicSiteChrome";

export function AuthenticatedTopBar() {
  const pathname = useSitePath();
  // Only the background of these pages differs; every page has the same header.
  const usesAccountShell = isMemberPage(pathname);
  const signedIn = Boolean(useSignedInUser());

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-account-shell", usesAccountShell);
    root.toggleAttribute("data-authenticated", usesAccountShell && signedIn);

    return () => {
      root.removeAttribute("data-account-shell");
      root.removeAttribute("data-authenticated");
    };
  }, [signedIn, usesAccountShell]);

  return <PublicHeader />;
}
