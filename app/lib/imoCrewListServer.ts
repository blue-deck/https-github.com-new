import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canonicalNationalityValue,
  countryOptionFromNationalityValue,
} from "./countries";
import { createImoCrewListDraft, type ImoCrewListDraft } from "./imoCrewList";
import { loadCrewPapers } from "./yachtCrewServer";
import type { OwnedYacht } from "./yachtAccessServer";

// The only place that reads birth dates for a captain: the IMO crew list is
// the document they are needed for.
const listedColumns =
  "crew_profile_id,position,status,created_at," +
  "crew_profiles(full_name,current_position,nationality,gender,date_of_birth)";

/** A crew list filled in from the yacht and the people on board right now. */
export async function loadCurrentImoCrewList(
  service: SupabaseClient,
  yacht: OwnedYacht,
): Promise<ImoCrewListDraft> {
  const { data, error } = await service
    .from("yacht_crew_memberships")
    .select(listedColumns)
    .eq("yacht_id", yacht.id)
    .eq("status", "active")
    .order("created_at", { ascending: true });
  if (error) throw error;

  const members = (data || []) as unknown as Array<Record<string, unknown>>;
  const papers = await loadCrewPapers(
    service,
    members.map((member) => String(member.crew_profile_id)),
  );
  const crew = members.map((member) => {
    const profile = (member.crew_profiles || {}) as Record<string, unknown>;
    return {
      ...member,
      crew_profiles: {
        ...profile,
        nationality: canonicalNationalityValue(profile.nationality),
        passport_expiry: papers
          .get(String(member.crew_profile_id))
          ?.find((paper) => paper.name === "Passport")?.expiryDate,
      },
    };
  });
  return createImoCrewListDraft(
    yacht.id,
    {
      name: yacht.name,
      flag:
        countryOptionFromNationalityValue(yacht.flag)?.countryEn || yacht.flag,
    },
    crew,
  );
}
