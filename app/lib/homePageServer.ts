import "server-only";

import { blogArticles } from "./blogPagesServer";
import { preparedContent } from "./pageRenewal";
import { createDefaultPublicJobSearchFilters } from "./publicJobSearch";
import { searchPublicJobs } from "./publicJobSearchServer";

const shownJobs = 3;
const shownPosts = 3;

/** What the home page shows of the site: the newest job posts and articles. */
export function homePageContent() {
  return preparedContent(
    "home",
    async () => {
      const [jobs, posts] = await Promise.all([
        newestJobs(),
        blogArticles(shownPosts),
      ]);
      return { jobs, posts };
    },
    { jobs: [], posts: { en: [], tr: [] } },
  );
}

async function newestJobs() {
  const filters = createDefaultPublicJobSearchFilters();
  const found = await searchPublicJobs({ ...filters, limit: shownJobs }, null);
  if (!found.ok) throw new Error(found.error);
  return found.jobs;
}
