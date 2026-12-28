import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { logAccountFailure } from "../../../lib/accountServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import { renewHomePage } from "../../../lib/pageRenewal";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../lib/storageDeletionServer";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Deletes the account with everything that belongs to it. For good. */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`account-deletion:${user.id}`, 10, 900_000);
  if (limited) return limited;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { password } = body.value;
  if (typeof password !== "string" || !password || password.length > 256) {
    return apiFailure("Enter your password.", 400, "invalid_password");
  }

  const check = await service.rpc("bluedeck_check_account_password", {
    p_user_id: user.id,
    p_password: password,
  });
  if (check.error) {
    logAccountFailure("password_not_checked", check.error);
    return notDeleted();
  }
  switch (check.data) {
    case "correct":
      break;
    case "too_many":
      return apiFailure(
        "Too many wrong passwords. Please try again in 15 minutes.",
        429,
        "too_many_passwords",
      );
    case "unavailable":
      return apiFailure(
        "This account has no password yet. Set one with “Forgot your password?”.",
        409,
        "no_password",
      );
    default:
      return apiFailure("This password is not correct.", 403, "wrong_password");
  }

  const { data, error } = await deleteAccount(service, user.id);
  if (error || !data) {
    logAccountFailure("account_not_deleted", error);
    return notDeleted();
  }
  if (!data.ok && data.reason === "administrator") {
    return apiFailure(
      "The account of an administrator cannot be deleted here.",
      409,
      "administrator",
    );
  }
  // "not_found" means that another tab was faster: the account is gone.

  renewHomePage();
  // The records are gone already; the files follow right after the answer.
  // Whatever fails here is tried again by the nightly job.
  after(async () => {
    await drainStorageDeletions(service, Date.now() + 40_000);
  });
  return privateNextResponse.json({ deleted: true });
}

/** The codes of the database for: somebody else was busy with the same. */
const collisions = ["23503", "40001", "40P01", "55P03"];

/**
 * All or nothing. When an employer answers an application at the very moment
 * it is being deleted, nothing was deleted and the next attempt succeeds.
 */
async function deleteAccount(service: SupabaseClient, userId: string) {
  for (let attempt = 1; ; attempt += 1) {
    const answer = await service.rpc("bluedeck_delete_account", {
      p_user_id: userId,
    });
    const collided = collisions.includes(answer.error?.code || "");
    if (!collided || attempt === 3) return answer;
  }
}

function notDeleted() {
  return apiFailure(
    "Your account could not be deleted. Please try again or write to info@bluedeck.app.",
    500,
  );
}
