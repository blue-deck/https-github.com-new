import { NextResponse } from "next/server";
import { languageCookie } from "../../lib/languageAddresses";
import { isLanguage } from "../../lib/languages";
import { apiFailure, readMemberJson } from "../../lib/memberRequestServer";
import { invalidRequest } from "../../lib/memberSubjectsServer";
import { isTrustedSameOriginMutation } from "../../lib/requestOriginServer";

export const runtime = "nodejs";

/**
 * Remembers the chosen language for a year. The page has written it down
 * already, but Safari forgets that after a week without a visit.
 */
export async function POST(request: Request) {
  if (!isTrustedSameOriginMutation(request)) {
    return apiFailure("This request is not allowed.", 403, "not_allowed");
  }
  const body = await readMemberJson(request, 200);
  if ("response" in body) return body.response;
  const { language } = body.value;
  if (!isLanguage(language)) return invalidRequest();

  const answer = new NextResponse(null, { status: 204 });
  answer.cookies.set(languageCookie, language, {
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
  });
  return answer;
}
