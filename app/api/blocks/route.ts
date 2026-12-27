import type { NextRequest } from "next/server";
import {
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import type { MemberBlock } from "../../lib/memberSubjects";
import {
  invalidRequest,
  memberActionFailed,
  readMemberSubject,
  subjectFailure,
} from "../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../lib/privateApiResponse";

export const runtime = "nodejs";

/**
 * Everybody a member blocked. With `kind` and `id` only the number of the block
 * on that person, or null.
 */
export async function GET(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `blocks:read:${member.user.id}`,
    600,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const question = request.nextUrl.searchParams;
  if (question.has("kind")) {
    const subject = readMemberSubject({
      kind: question.get("kind"),
      id: question.get("id"),
      memberId: question.get("memberId"),
    });
    if (!subject) return invalidRequest();
    const { data, error } = await member.service.rpc("bluedeck_find_block", {
      p_user_id: member.user.id,
      ...subject,
    });
    if (error) return memberActionFailed("block_not_found", error);
    return privateNextResponse.json({ ok: true, blockId: data ?? null });
  }

  const { data, error } = await member.service.rpc("bluedeck_list_blocks", {
    p_user_id: member.user.id,
  });
  if (error) return memberActionFailed("blocks_not_loaded", error);
  return privateNextResponse.json({ ok: true, blocks: data as MemberBlock[] });
}

export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  // Nobody has to block many people at once. Blocking one captain after the
  // other would tell who is behind a job post: at the right one it disappears.
  const limited = memberRateLimit(
    `blocks:new:${member.user.id}`,
    30,
    60 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 1_024);
  if ("response" in body) return body.response;
  const subject = readMemberSubject(body.value);
  if (!subject) return invalidRequest();

  const { data, error } = await member.service.rpc("bluedeck_block_member", {
    p_user_id: member.user.id,
    ...subject,
  });
  if (error) return memberActionFailed("person_not_blocked", error);
  if (data?.ok !== true) {
    return subjectFailure(
      data?.reason,
      "You have blocked very many people. Remove a block in Settings first.",
    );
  }
  return privateNextResponse.json({ ok: true, blockId: data.blockId });
}
