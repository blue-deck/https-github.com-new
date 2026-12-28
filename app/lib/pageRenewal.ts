import "server-only";

import { revalidatePath } from "next/cache";
import { noteFailure } from "./siteErrorsServer";

// Some pages are prepared ahead, once per language, and handed out as they
// are. They renew themselves every few minutes, and at once when something on
// them changes.

/** When a job post or an article appears, changes or goes. */
export function renewHomePage() {
  renew("/[lang]");
}

export function renewBlog() {
  renew("/[lang]", "/[lang]/blog", "/[lang]/blog/[slug]");
}

/** From now on the next visitor gets these pages as they should be. */
function renew(...pages: string[]) {
  try {
    for (const page of pages) revalidatePath(page, "page");
  } catch (error) {
    // The change itself is saved, and the pages renew themselves in time.
    noteFailure("pages", "not_renewed", error);
  }
}

/**
 * What a page prepared ahead shows. When it cannot be loaded later, the page
 * that is there stays. While the site is being built there is none yet, and
 * maybe no database either: it then begins with `nothing`.
 */
export async function preparedContent<Content>(
  page: string,
  load: () => Promise<Content>,
  nothing: Content,
) {
  try {
    return await load();
  } catch (error) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw error;
    console.warn(`[${page}] prepared without its content`, error);
    return nothing;
  }
}
