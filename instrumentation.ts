import type { Instrumentation } from "next";

/**
 * What no route and no page catches itself. The answer does not wait until it
 * is written down; the hosting keeps the program awake for so long.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  context,
) => {
  const noted = import("./app/lib/siteErrorsServer").then(
    ({ noteServerError }) => noteServerError(error, context.routePath),
  );
  const keepAwake = hosting()?.get()?.waitUntil;
  if (keepAwake) keepAwake(noted);
  else await noted;
};

/** How Next's own `after` finds it as well; `after` is not allowed here. */
function hosting() {
  return (
    globalThis as {
      [key: symbol]:
        | {
            get(): { waitUntil?: (work: Promise<unknown>) => void } | undefined;
          }
        | undefined;
    }
  )[Symbol.for("@next/request-context")];
}
