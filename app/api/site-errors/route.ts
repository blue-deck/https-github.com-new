import { apiFailure, readMemberJson } from "../../lib/memberRequestServer";
import { invalidRequest } from "../../lib/memberSubjectsServer";
import { isTrustedSameOriginMutation } from "../../lib/requestOriginServer";
import { consumeRequestRateLimit } from "../../lib/requestRateLimitServer";
import {
  browserName,
  errorPlace,
  errorSteps,
  errorText,
  isRobot,
} from "../../lib/siteErrors";
import { saveSiteError } from "../../lib/siteErrorStore";
import { getClientIp } from "../../lib/turnstileServer";

export const runtime = "nodejs";

/** A browser tells that something broke; nobody has to be signed in. */
export async function POST(request: Request) {
  if (!isTrustedSameOriginMutation(request)) {
    return apiFailure("This request is not allowed.", 403, "not_allowed");
  }
  const { allowed } = consumeRequestRateLimit(
    `site-errors:${getClientIp(request) || "unknown"}`,
    20,
    10 * 60 * 1_000,
  );
  if (!allowed) return apiFailure("Too many reports.", 429, "rate_limited");

  const body = await readMemberJson(request, 16 * 1_024);
  if ("response" in body) return body.response;
  const { place, message, detail, build } = body.value;
  if (
    typeof place !== "string" ||
    typeof message !== "string" ||
    !message.trim() ||
    typeof detail !== "string" ||
    typeof build !== "string"
  ) {
    return invalidRequest();
  }

  const browser = request.headers.get("user-agent") || "";
  if (!isRobot(browser)) {
    await saveSiteError("browser", {
      place: errorPlace(place),
      message: errorText(message),
      detail: [browserName(browser), ...errorSteps(detail)].join("\n"),
      build: /^[\w-]{1,100}$/.test(build) ? build : "",
    });
  }
  return new Response(null, { status: 204 });
}
