import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isAccountRole, type AccountRole } from "./accountRoles";
import {
  emailChangeMinutes,
  type AccountSettings,
  type AccountTies,
} from "./accountSettings";
import { noteFailure } from "./siteErrorsServer";

export type OpenedAccount = {
  role: AccountRole;
  position: string;
  name: string;
  /** Where the photo is stored; empty without one. */
  photo: string;
  profileId: string;
  crewId: string;
  /** True when a block stands between this member and somebody else. */
  blocksPeople: boolean;
  /** Every yacht this account opens, the own ones first. */
  yachts: Array<{ id: string; name: string }>;
};

/**
 * What this account is. The database first adds the records that an account
 * from the early days of BlueDeck is still missing.
 */
export async function openAccount(
  service: SupabaseClient,
  userId: string,
): Promise<OpenedAccount> {
  const { data, error } = await service.rpc("bluedeck_open_account", {
    p_user_id: userId,
  });
  if (error) throw error;
  if (!isAccountRole(data?.role) || data.complete !== true) {
    throw new Error("The account is not complete.");
  }
  return {
    role: data.role,
    position: text(data.position),
    name: text(data.name),
    photo: text(data.photo),
    profileId: text(data.profileId),
    crewId: text(data.crewId),
    blocksPeople: data.blocksPeople === true,
    yachts: Array.isArray(data.yachts)
      ? data.yachts.map((yacht: Record<string, unknown>) => ({
          id: text(yacht.id),
          name: text(yacht.name),
        }))
      : [],
  };
}

export async function loadAccountSettings(
  service: SupabaseClient,
  user: User,
): Promise<AccountSettings> {
  const { data, error } = await service.rpc("bluedeck_account_settings", {
    p_user_id: user.id,
  });
  if (error) throw error;
  if (!isAccountRole(data?.role)) {
    throw new Error("The account is not complete.");
  }
  return {
    name: text(data.name),
    email: user.email || "",
    newEmail: waitingEmail(user),
    role: data.role,
    position: text(data.position),
    ties: readAccountTies(data.ties),
  };
}

export function readAccountTies(value: unknown): AccountTies {
  const ties = (value || {}) as Record<string, unknown>;
  return {
    yachts: Number(ties.yachts) || 0,
    yachtsOnBoard: Number(ties.yachtsOnBoard) || 0,
  };
}

/** The sign-in service keeps an address long after its links have expired. */
function waitingEmail(user: User) {
  const sentAt = Date.parse(user.email_change_sent_at || "");
  return user.new_email && Date.now() - sentAt < emailChangeMinutes * 60 * 1_000
    ? user.new_email
    : null;
}

export function logAccountFailure(event: string, error: unknown) {
  noteFailure("account", event, error);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
