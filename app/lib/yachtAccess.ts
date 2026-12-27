import { supabase } from "./supabase";

/**
 * What the signed-in member is to one yacht. Row level security only returns
 * yachts the member owns or works on, and every write is checked again by the
 * server; this decides which screen to show.
 */
export type YachtAccess = "signed-out" | "owner" | "crew" | "none";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Owners move between the pages of one yacht all the time. Remembering only
// that answer keeps those pages from showing the entrance check again.
let ownedYachtKey = "";

export async function loadYachtAccess(yachtId: string): Promise<YachtAccess> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return "signed-out";
  if (!uuidPattern.test(yachtId)) return "none";

  const key = `${session.user.id}:${yachtId.toLowerCase()}`;
  if (ownedYachtKey === key) return "owner";

  const { data, error } = await supabase
    .from("yachts")
    .select("owner_id")
    .eq("id", yachtId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return "none";
  if (data.owner_id !== session.user.id) return "crew";
  ownedYachtKey = key;
  return "owner";
}
