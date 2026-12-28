import type { Instrumentation } from "next";

/** What no route and no page catches itself. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  context,
) => {
  const { noteServerError } = await import("./app/lib/siteErrorsServer");
  await noteServerError(error, context.routePath);
};
