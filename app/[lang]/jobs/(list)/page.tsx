import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { publicPage } from "../../../lib/pageMetadata";
import {
  parsePublicJobSearchParams,
  publicJobSearchParams,
} from "../../../lib/publicJobSearch";
import { publicJobSearchTaxonomy } from "../../../lib/publicJobSearchConfig";
import { searchPublicJobs } from "../../../lib/publicJobSearchServer";
import { consumeRequestRateLimit } from "../../../lib/requestRateLimitServer";
import { addressParams } from "../../../lib/addressParams";
import { getClientIp } from "../../../lib/turnstileServer";
import { JobSearch } from "../JobSearch";
import { jobSearchPath } from "../jobSearchTerms";

export const dynamic = "force-dynamic";

export const generateMetadata = publicPage("/jobs", {
  en: {
    title: "Yacht crew jobs | BlueDeck",
    description:
      "Current jobs on yachts, posted by captains, owners and management companies.",
  },
  tr: {
    title: "Yat iş ilanları | BlueDeck",
    description:
      "Yatlardaki güncel işler: kaptanlardan, yat sahiplerinden ve yönetim şirketlerinden.",
  },
});

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = addressParams(await searchParams);
  // How links to a search looked in the first version of the site.
  const formerWord = params.get("query");
  params.delete("query");
  if (formerWord && !params.has("q")) params.set("q", formerWord);

  const parsed = parsePublicJobSearchParams(params, publicJobSearchTaxonomy);
  if (!parsed.ok) redirect("/jobs");
  if (parsed.cursor || formerWord) redirect(jobSearchPath(parsed.filters));

  const requestHeaders = await headers();
  const clientIp =
    getClientIp(
      new Request("http://bluedeck.local/jobs", { headers: requestHeaders }),
    ) || "unknown";
  const allowed = consumeRequestRateLimit(
    `public-job-search:${clientIp}`,
    120,
    10 * 60 * 1_000,
  ).allowed;
  const result = allowed ? await searchPublicJobs(parsed.filters, null) : null;
  return (
    <JobSearch
      first={
        result?.ok
          ? {
              search: publicJobSearchParams(parsed.filters).toString(),
              page: {
                entries: result.jobs,
                total: result.total,
                cursor: result.nextCursor,
              },
            }
          : null
      }
    />
  );
}
