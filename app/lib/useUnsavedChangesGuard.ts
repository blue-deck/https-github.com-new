"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { confirmAction, type ConfirmationRequest } from "./feedback";

/**
 * Asks before unsaved work is lost: closing or reloading the tab uses the
 * browser's own question, links inside the site use the shared dialog.
 */
export function useUnsavedChangesGuard(
  dirty: boolean,
  question: ConfirmationRequest,
) {
  const router = useRouter();
  const latest = useRef({ dirty, question });

  useEffect(() => {
    latest.current = { dirty, question };
  }, [dirty, question]);

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!latest.current.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }

    function guardLink(event: MouseEvent) {
      if (
        !latest.current.dirty ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link =
        event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.target === "_blank" ||
        link.hasAttribute("download") ||
        link.getAttribute("href")?.startsWith("#")
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      const destination = new URL(link.href);
      void confirmAction(latest.current.question).then((confirmed) => {
        if (!confirmed) return;
        latest.current.dirty = false;
        if (destination.origin === window.location.origin) {
          router.push(
            `${destination.pathname}${destination.search}${destination.hash}`,
          );
        } else {
          window.location.assign(destination.href);
        }
      });
    }

    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", guardLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", guardLink, true);
    };
  }, [router]);
}
