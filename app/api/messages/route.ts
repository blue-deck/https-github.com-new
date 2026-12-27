import type { NextRequest } from "next/server";
import {
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
  readMemberSubject,
  subjectFailure,
} from "../../lib/memberSubjectsServer";
import {
  conversationListLimit,
  conversationListStep,
  type ConversationEntry,
  type ConversationList,
} from "../../lib/messages";
import { privateNextResponse } from "../../lib/privateApiResponse";

export const runtime = "nodejs";

/** The conversations of a member, the latest message first. */
export async function GET(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `messages:list:${member.user.id}`,
    600,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const asked = Number(request.nextUrl.searchParams.get("show"));
  const size = Math.min(
    Math.max(Number.isInteger(asked) ? asked : 0, conversationListStep),
    conversationListLimit,
  );
  const { data, error } = await member.service.rpc(
    "bluedeck_list_conversations",
    { p_user_id: member.user.id, p_limit: size + 1 },
  );
  if (error) return memberActionFailed("conversations_not_loaded", error);

  const found = data as ConversationEntry[];
  const list: ConversationList = {
    conversations: found.slice(0, size),
    more: found.length > size,
  };
  return privateNextResponse.json({ ok: true, ...list });
}

/** Opens the conversation with somebody; it begins with the first message. */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `messages:open:${member.user.id}`,
    120,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 1_024);
  if ("response" in body) return body.response;
  const subject = readMemberSubject(body.value);
  if (!subject) return invalidRequest();

  const { data, error } = await member.service.rpc(
    "bluedeck_open_conversation",
    { p_user_id: member.user.id, ...subject },
  );
  if (error?.code === "22023") return invalidRequest();
  if (error) return memberActionFailed("conversation_not_opened", error);
  if (data?.ok !== true) {
    return subjectFailure(
      data?.reason,
      "You have started many conversations today. Please try again tomorrow.",
    );
  }
  return privateNextResponse.json({
    ok: true,
    conversationId: data.conversationId,
  });
}
