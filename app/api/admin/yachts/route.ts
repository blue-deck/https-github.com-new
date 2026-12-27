import type { NextRequest } from "next/server";
import { administratorFailure } from "../../../lib/administratorServer";
import {
  adminYachtListSize,
  type AdminYacht,
  type AdminYachtList,
} from "../../../lib/adminYachts";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

type YachtRow = {
  id: string;
  name: string | null;
  model: string | null;
  captain_name: string | null;
  captain_email: string | null;
  crew_count: number;
  created_at: string;
  paused: boolean;
  pause_reason: string | null;
  paused_at: string | null;
};

/** The yachts on BlueDeck; `search` looks for a yacht or its captain. */
export async function GET(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-yachts:list:${member.user.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { data, error } = await member.service.rpc(
    "bluedeck_list_yachts_for_admin",
    {
      p_admin_user_id: member.user.id,
      p_search: (request.nextUrl.searchParams.get("search") || "").slice(
        0,
        100,
      ),
      p_limit: adminYachtListSize + 1,
    },
  );
  if (error) return administratorFailure("yacht_list_failed", error);

  const rows = (data || []) as YachtRow[];
  const list: AdminYachtList = {
    more: rows.length > adminYachtListSize,
    yachts: rows.slice(0, adminYachtListSize).map((row): AdminYacht => ({
      id: row.id,
      name: row.name || "BlueDeck yacht",
      model: row.model || "",
      captainName: row.captain_name || "",
      captainEmail: row.captain_email || "",
      crewCount: row.crew_count,
      createdAt: row.created_at,
      paused: row.paused
        ? { reason: row.pause_reason || "", since: row.paused_at || "" }
        : null,
    })),
  };
  return privateNextResponse.json({ ok: true, ...list });
}
