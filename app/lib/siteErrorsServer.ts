import "server-only";

import { after } from "next/server";
import { errorPlace, errorSteps, errorText } from "./siteErrors";
import { saveSiteError } from "./siteErrorStore";

const build = process.env.BLUEDECK_BUILD || "";

/**
 * Writes down that something failed, for the log of the hosting and for the
 * administrators (/admin/site-errors). What somebody did wrong is no failure:
 * a wrong password, a full list. `about` goes to the hosting only.
 */
export function noteFailure(
  place: string,
  event: string,
  error?: unknown,
  about?: Record<string, string | number | boolean | null | undefined>,
) {
  const { code, message } = readError(error);
  console.error(`[${place}]`, { event, code, message, ...about });
  const save = () =>
    saveSiteError("server", {
      place,
      message: code ? `${event} (${code})` : event,
      detail: message || "",
      build,
    });
  try {
    // Nobody waits for it.
    after(save);
  } catch {
    // Outside of a request there is no "after".
    void save();
  }
}

/** A failure that no route and no page has caught. */
export async function noteServerError(error: unknown, routePath: string) {
  const { name, message, stack, cause } =
    error instanceof Error
      ? error
      : { name: "Error", message: String(error), stack: "", cause: null };
  // Somebody left before the answer was ready.
  if (/abort/i.test(name)) return;
  // What it came from says more than the sentence of the page.
  const reason = readError(cause);
  await saveSiteError("server", {
    place: errorPlace(routePath),
    message:
      errorText(`${name}: ${message}`) +
      (reason.code ? ` (${reason.code})` : ""),
    detail: [reason.message, ...errorSteps(stack || "")]
      .filter(Boolean)
      .join("\n"),
    build,
  });
}

/** What the database, the sign-in service or a program says about a failure. */
function readError(error: unknown): { code?: string; message?: string } {
  if (typeof error === "string") return { message: errorText(error) };
  if (!error || typeof error !== "object") return {};
  const { code, status, statusCode, message, cause } = error as Record<
    string,
    unknown
  >;
  // "fetch failed" says nothing; what stopped it is one step below.
  const inner = Object(cause) as Record<string, unknown>;
  const mark = code || status || statusCode || inner.code;
  const said = [message, inner.message].filter(
    (text): text is string => typeof text === "string" && text !== "",
  );
  return {
    code: mark ? errorText(String(mark)).slice(0, 60) : undefined,
    message: said.length ? errorText(said.join(": ")) : undefined,
  };
}
