import { errorPlace, errorSteps, errorText } from "./siteErrors";

// Once is enough: the page of the administrators counts how often it happens.
const told = new Set<string>();
const mostPerVisit = 5;

/**
 * Tells BlueDeck that its program failed on this page. What browser extensions
 * do wrong, or a connection that is gone, is no fault of the site.
 */
export function noteBrowserError(error: unknown) {
  if (!(error instanceof Error) || !isFaultOfTheSite(error)) return;
  // The server has written down its own part already.
  if ("digest" in error && error.digest) return;
  tell(`${error.name}: ${error.message}`, errorSteps(error.stack || ""));
}

/** For what does not work although no program failed. */
export function noteBrowserProblem(message: string) {
  tell(message, []);
}

function isFaultOfTheSite({ name, message, stack = "" }: Error) {
  return (
    stack.includes("/_next/") &&
    !stack.includes("-extension:") &&
    name !== "AbortError" &&
    name !== "TimeoutError" &&
    // How the browsers say that there was no connection.
    !/failed to fetch|load failed|networkerror|network connection/i.test(
      message,
    )
  );
}

function tell(message: string, steps: string[]) {
  const report = {
    place: errorPlace(window.location.pathname),
    message: errorText(message),
    detail: steps.join("\n"),
    build: document.documentElement.dataset.build || "",
  };
  const mark = `${report.place} ${report.message}`;
  if (
    navigator.onLine === false ||
    told.size >= mostPerVisit ||
    told.has(mark)
  ) {
    return;
  }
  told.add(mark);
  // `keepalive`: the report goes out even if the page is left right away.
  void fetch("/api/site-errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
    credentials: "omit",
    keepalive: true,
  }).catch(() => undefined);
}
