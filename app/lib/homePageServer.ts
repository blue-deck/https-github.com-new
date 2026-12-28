import "server-only";

import {
  getPublishedPosts,
  publishedSummaries,
} from "../[lang]/blog/_components/published-guides";
import { createDefaultPublicJobSearchFilters } from "./publicJobSearch";
import { searchPublicJobs } from "./publicJobSearchServer";

const shownJobs = 3;
const shownPosts = 3;

/** What the home page shows of the site: the newest job posts and articles. */
export async function homePageContent() {
  try {
    const [jobs, posts] = await Promise.all([newestJobs(), newestPosts()]);
    return { jobs, posts };
  } catch (error) {
    // Later the page that is there stays when it cannot be renewed. While the
    // site is being built there is none yet, and maybe no database either.
    if (process.env.NEXT_PHASE !== "phase-production-build") throw error;
    console.warn("[home] prepared without job posts and articles", error);
    return { jobs: [], posts: { en: [], tr: [] } };
  }
}

async function newestJobs() {
  const filters = createDefaultPublicJobSearchFilters();
  const found = await searchPublicJobs({ ...filters, limit: shownJobs }, null);
  if (!found.ok) throw new Error(found.error);
  return found.jobs;
}

async function newestPosts() {
  return publishedSummaries((await getPublishedPosts()).slice(0, shownPosts));
}
