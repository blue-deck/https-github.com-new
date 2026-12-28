import "server-only";

import { revalidatePath } from "next/cache";
import { noteFailure } from "./siteErrorsServer";

/** When a job post or an article appears, changes or goes. */
export function renewHomePage() {
  renew("/[lang]");
}

export function renewBlog() {
  renew("/[lang]", "/[lang]/blog", "/[lang]/blog/[slug]");
}

/**
 * Some pages are prepared ahead, once per language, and handed out as they
 * are. From now on the next visitor gets them as they should be.
 */
function renew(...pages: string[]) {
  try {
    for (const page of pages) revalidatePath(page, "page");
  } catch (error) {
    // The change itself is saved, and the pages renew themselves in time.
    noteFailure("pages", "not_renewed", error);
  }
}
