import { administratorFailure } from "../../../lib/administratorServer";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import type { SiteError } from "../../../lib/siteErrors";

export const runtime = "nodejs";

/** What broke on the site within the last month. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-site-errors:list:${member.user.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { data, error } = await member.service.rpc(
    "bluedeck_list_site_errors",
    { p_admin_user_id: member.user.id },
  );
  return error
    ? administratorFailure("site_errors_not_loaded", error)
    : privateNextResponse.json({ ok: true, errors: data as SiteError[] });
}
