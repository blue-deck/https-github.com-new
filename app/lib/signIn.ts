import { useSyncExternalStore } from "react";
import { safeInternalPath } from "./site";

type Service = "login" | "signup" | "resend-confirmation" | "forgot-password";

/**
 * What a sign-in service said; `code` tells in a word why it refused, and
 * `wait` how many seconds somebody has to wait who has tried too often.
 */
export type SignInAnswer =
  | { ok: true; answer: Record<string, unknown> }
  | { ok: false; code: string; wait: number };

const patience = 25_000;

export async function askSignIn(
  service: Service,
  body: Record<string, unknown>,
): Promise<SignInAnswer> {
  try {
    const response = await fetch(`/api/auth/${service}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(patience),
    });
    const answer: Record<string, unknown> = await response.json();
    if (response.ok && !answer.error) return { ok: true, answer };
    return {
      ok: false,
      code: response.status === 429 ? "rate_limited" : `${answer.code || ""}`,
      wait: Number(response.headers.get("retry-after")) || 0,
    };
  } catch {
    return { ok: false, code: "unreachable", wait: 0 };
  }
}

/** The page somebody wanted to open before they were asked to log in. */
export function readNextPage() {
  return safeInternalPath(
    new URLSearchParams(window.location.search).get("next"),
  );
}

const usualPage = safeInternalPath();
const neverChanges = () => () => {};

export function useNextPage() {
  return useSyncExternalStore(neverChanges, readNextPage, () => usualPage);
}

/** Another sign-in page that still knows where somebody wants to go. */
export function keepingNextPage(path: string, next: string) {
  return next === usualPage ? path : `${path}?next=${encodeURIComponent(next)}`;
}

let address = "";

/**
 * The e-mail address typed on one of these pages, so that nobody types it a
 * second time on the next one. A reload forgets it.
 */
export function typedEmail() {
  return address;
}

export function rememberEmail(email: string) {
  address = email.trim();
}
