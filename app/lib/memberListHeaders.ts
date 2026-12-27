/**
 * The public lists answer everyone. `asMember` asks in the member's own name:
 * for filters that need an account and to leave out blocked people.
 */
export async function memberListHeaders(
  asMember: boolean,
): Promise<Record<string, string>> {
  if (!asMember) return { Accept: "application/json" };
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  return {
    Accept: "application/json",
    Authorization: `Bearer ${data.session?.access_token || ""}`,
  };
}
