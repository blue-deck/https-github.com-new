import "server-only";

import { apiFailure } from "./memberRequestServer";

/**
 * Administrator functions check the account themselves, so no route can forget
 * it. This turns their refusal into an answer.
 */
export function administratorFailure(
  event: string,
  error: { code?: string } | null,
) {
  if (error?.code === "42501") {
    return apiFailure(
      "This page is for BlueDeck administrators.",
      403,
      "administrator_only",
    );
  }
  console.error("[administration]", { event, code: error?.code });
  return apiFailure(
    "This could not be completed. Please try again.",
    500,
    "failed",
  );
}
