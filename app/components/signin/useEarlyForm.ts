"use client";

import { useCallback, useRef } from "react";
import { rememberEmail } from "../../lib/signIn";

/**
 * For a form that is seen before the program behind it has arrived. On a slow
 * connection somebody fills it in, and even sends it, in the meantime. Nothing
 * of that is lost: `takeOver` gets what was typed and whether somebody is
 * still at it. The script in app/layout.tsx has held back the press on the
 * button, and now it counts.
 */
export function useEarlyForm(
  takeOver?: (typed: FormData, begun: boolean) => void,
) {
  const first = useRef(takeOver);
  const ref = useCallback((form: HTMLFormElement | null) => {
    if (form?.dataset.early === undefined) return;
    const sent = form.dataset.early === "sent";
    delete form.dataset.early;

    const typed = new FormData(form);
    const email = `${typed.get("email") ?? ""}`;
    if (email) rememberEmail(email);
    first.current?.(typed, form.contains(document.activeElement));
    // Once the page knows what was typed.
    if (sent) setTimeout(() => form.requestSubmit());
  }, []);

  return {
    ref,
    // Where that script does not run, this keeps a password out of the address.
    method: "post",
    "data-early": "",
    suppressHydrationWarning: true,
  } as const;
}
