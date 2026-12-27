import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
} from "../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../lib/privateApiResponse";
import {
  canonicalPublicJobSearchFilters,
  parsePublicJobSearchParams,
} from "../../lib/publicJobSearch";
import { publicJobSearchTaxonomy } from "../../lib/publicJobSearchConfig";

export const runtime = "nodejs";

/** From now on the member hears about every new job post for this search. */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `job-alerts:${member.user.id}`,
    60,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 2 * 1_024);
  if ("response" in body) return body.response;
  if (typeof body.value.search !== "string") return invalidRequest();
  const wanted = parsePublicJobSearchParams(
    new URLSearchParams(body.value.search),
    publicJobSearchTaxonomy,
  );
  if (!wanted.ok) return invalidRequest();
  // How the list is sorted makes no difference for a single new post.
  const search = canonicalPublicJobSearchFilters({
    ...wanted.filters,
    sort: "newest",
  });
  if (search.length > 600) {
    return apiFailure(
      "This search has too many filters. Remove some of them first.",
      400,
      "too_long",
    );
  }

  const { data, error } = await member.service.rpc("bluedeck_save_job_alert", {
    p_user_id: member.user.id,
    p_search: search,
  });
  if (error) return memberActionFailed("job_alert_not_saved", error);
  if (data?.ok !== true) {
    return apiFailure(
      "You can save 10 searches. Remove one in Settings first.",
      409,
      "too_many",
    );
  }
  return privateNextResponse.json({ ok: true, alert: { id: data.id, search } });
}
