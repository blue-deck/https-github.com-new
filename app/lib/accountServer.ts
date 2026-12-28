import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  emailChangeMinutes,
  type AccountSettings,
  type AccountTies,
} from "./accountSettings";
import { signCrewPortfolioReference } from "./crewPortfolioStorage";
import {
  isMarketplaceAccountRole,
  type MarketplaceAccountRole,
} from "./marketplaceCapabilities";
import { resolveSupabaseUrl } from "./supabaseConfig";

export type OpenedAccount = {
  role: MarketplaceAccountRole;
  position: string;
  name: string;
  /** Where the photo is stored; empty without one. */
  photo: string;
  profileId: string;
  crewId: string;
  /** False while the administrator has paused publishing for this account. */
  canPublishJobs: boolean;
  /** True while the administrator has taken the profile out of Find Crew. */
  profileHidden: boolean;
  /** True when a block stands between this member and somebody else. */
  blocksPeople: boolean;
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
  if (!isMarketplaceAccountRole(data?.role) || data.complete !== true) {
    throw new Error("The account is not complete.");
  }
  return {
    role: data.role,
    position: text(data.position),
    name: text(data.name),
    photo: text(data.photo),
    profileId: text(data.profileId),
    crewId: text(data.crewId),
    canPublishJobs: data.canPublishJobs === true,
    profileHidden: data.profileHidden === true,
    blocksPeople: data.blocksPeople === true,
  };
}

/** A private address of the own photo that works for an hour. */
export function signOwnPhoto(
  service: SupabaseClient,
  photo: string,
  ownerIds: readonly string[],
) {
  return signCrewPortfolioReference(
    service,
    photo,
    ownerIds,
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
}

export async function loadAccountSettings(
  service: SupabaseClient,
  user: User,
): Promise<AccountSettings> {
  const { data, error } = await service.rpc("bluedeck_account_settings", {
    p_user_id: user.id,
  });
  if (error) throw error;
  if (!isMarketplaceAccountRole(data?.role)) {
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
    openJobPosts: Number(ties.openJobPosts) || 0,
    yachtsOnBoard: Number(ties.yachtsOnBoard) || 0,
    openApplications: Number(ties.openApplications) || 0,
    teamLinks: Number(ties.teamLinks) || 0,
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
  const code = (error as { code?: unknown } | null)?.code;
  console.error("[account]", {
    event,
    code: typeof code === "string" ? code : undefined,
  });
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
