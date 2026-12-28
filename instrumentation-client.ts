import { noteBrowserError } from "./app/lib/browserErrors";

// What no page catches itself. This runs before the page comes to life.
window.addEventListener("error", (event) => noteBrowserError(event.error));
window.addEventListener("unhandledrejection", (event) =>
  noteBrowserError(event.reason),
);
