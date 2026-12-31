import "server-only";

import { blogArticles } from "./blogPagesServer";
import { preparedContent } from "./pageRenewal";

const shownPosts = 3;

/** What the home page shows of the site: the newest articles. */
export function homePageContent() {
  return preparedContent(
    "home",
    async () => ({ posts: await blogArticles(shownPosts) }),
    { posts: { en: [], tr: [] } },
  );
}
