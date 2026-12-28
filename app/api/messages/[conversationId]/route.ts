import type { NextRequest } from "next/server";
import { isCanonicalUuid } from "../../../lib/activeBearerClaims";
import { deliverSoon } from "../../../lib/deliveriesServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
  type MemberRequest,
} from "../../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
  subjectFailure,
} from "../../../lib/memberSubjectsServer";
import {
  messageLimit,
  type Conversation,
  type Message,
} from "../../../lib/messages";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { hasRefusedWords } from "../../../lib/refusedWords";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ conversationId: string }> };

const pageSize = 50;

/** The newest messages, or with `before` the ones before that message. */
export async function GET(request: NextRequest, context: RouteContext) {
  const access = await openConversation(request, context, "read", 1_500);
  if ("response" in access) return access.response;

  const before = request.nextUrl.searchParams.get("before");
  if (before !== null && !isMessageId(Number(before))) return invalidRequest();
  const { data, error } = await access.member.service.rpc(
    "bluedeck_read_conversation",
    {
      p_user_id: access.member.user.id,
      p_conversation_id: access.conversationId,
      p_before_id: before === null ? null : Number(before),
      p_limit: pageSize,
    },
  );
  if (error) return memberActionFailed("conversation_not_read", error);
  if (data?.ok !== true) return subjectFailure(data?.reason);
  return privateNextResponse.json(data as Conversation & { ok: true });
}

/** Sends a message. The same `key` again is the same message, not a second one. */
export async function POST(request: Request, context: RouteContext) {
  const access = await openConversation(request, context, "send", 300);
  if ("response" in access) return access.response;

  // Every character may take several bytes.
  const body = await readMemberJson(request, 16 * 1_024);
  if ("response" in body) return body.response;
  const { text, key } = body.value;
  const message =
    typeof text === "string" ? text.replace(/\0/g, "").trim() : "";
  if (!isCanonicalUuid(key)) return invalidRequest();
  if (!message || message.length > messageLimit) {
    return apiFailure(
      "Write a message of up to 2,000 characters.",
      400,
      "invalid_message",
    );
  }

  const { data, error } = await access.member.service.rpc(
    "bluedeck_send_message",
    {
      p_user_id: access.member.user.id,
      p_conversation_id: access.conversationId,
      p_body: message,
      p_key: key,
    },
  );
  if (hasRefusedWords(error)) {
    return refusedWordsFailure();
  }
  if (error) return memberActionFailed("message_not_sent", error);
  if (data?.ok !== true) {
    return subjectFailure(
      data?.reason,
      "You are sending messages very quickly. Please wait a moment and try again.",
    );
  }
  deliverSoon(access.member.service);
  return privateNextResponse.json({
    ok: true,
    message: data.message as Message,
  });
}

/** Remembers up to which message the member has read. */
export async function PATCH(request: Request, context: RouteContext) {
  const access = await openConversation(request, context, "mark", 1_500);
  if ("response" in access) return access.response;

  const body = await readMemberJson(request, 256);
  if ("response" in body) return body.response;
  const { readUpTo } = body.value;
  if (!isMessageId(readUpTo)) return invalidRequest();
  const { error } = await access.member.service.rpc(
    "bluedeck_mark_conversation_read",
    {
      p_user_id: access.member.user.id,
      p_conversation_id: access.conversationId,
      p_message_id: readUpTo,
    },
  );
  return error
    ? memberActionFailed("conversation_not_marked", error)
    : privateNextResponse.json({ ok: true });
}

/** Deletes the conversation for this member; the other person keeps it. */
export async function DELETE(request: Request, context: RouteContext) {
  const access = await openConversation(request, context, "delete", 120);
  if ("response" in access) return access.response;

  const { data, error } = await access.member.service.rpc(
    "bluedeck_clear_conversation",
    {
      p_user_id: access.member.user.id,
      p_conversation_id: access.conversationId,
    },
  );
  if (error) return memberActionFailed("conversation_not_deleted", error);
  return data === true
    ? privateNextResponse.json({ ok: true })
    : subjectFailure("not_found");
}

async function openConversation(
  request: Request,
  context: RouteContext,
  action: string,
  limit: number,
): Promise<
  { member: MemberRequest; conversationId: string } | { response: Response }
> {
  const conversationId = (await context.params).conversationId.toLowerCase();
  if (!isCanonicalUuid(conversationId)) {
    return { response: subjectFailure("not_found") };
  }
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const limited = memberRateLimit(
    `messages:${action}:${member.user.id}`,
    limit,
    10 * 60 * 1_000,
  );
  return limited ? { response: limited } : { member, conversationId };
}

function isMessageId(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}
