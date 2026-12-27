import type { SupabaseClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  apiFailure,
  authenticateMember,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { signChecklistTaskPhotoUrls } from "../../../../lib/privateStorageUrls";
import { resolveSupabaseUrl } from "../../../../lib/supabaseConfig";
import {
  getDefaultPositionForAccountType,
  getDepartmentByPosition,
  getPosition,
} from "../../../../lib/yachtOperations";

type RouteContext = { params: Promise<{ id: string }> };
type ChecklistItem = {
  completed_by: string | null;
  [column: string]: unknown;
};
type Checklist = {
  yacht_checklist_items: ChecklistItem[] | null;
  [column: string]: unknown;
};

const maximumCrewUpdateRequestBytes = 8 * 1024;
const checklistRetentionMonths = 6;

// A crew member's yacht file: contact details plus the travel document fields
// used to prepare the IMO crew list.
const rosterColumns = `
  *,
  crew_profiles (
    id,
    user_id,
    email,
    full_name,
    public_crew_id,
    current_position,
    phone,
    nationality,
    gender,
    date_of_birth,
    passport_number,
    passport_expiry,
    visa_country,
    visa_expiry,
    seaman_book_expiry,
    stcw_expiry,
    medical_expiry
  )
`;

export async function GET(request: Request, context: RouteContext) {
  const yachtId = (await context.params).id.trim().toLowerCase();
  if (!isCanonicalUuid(yachtId)) return yachtNotFound();

  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { user, service } = member;

  const access = await loadOwnedYacht(service, yachtId, user.id);
  if ("response" in access) return access.response;
  const { yacht } = access;

  const retentionStart = new Date();
  retentionStart.setUTCMonth(
    retentionStart.getUTCMonth() - checklistRetentionMonths,
  );
  const retentionCutoff = retentionStart.toISOString();

  const [rosterResponse, checklistResponse] = await Promise.all([
    service
      .from("yacht_crew_memberships")
      .select(rosterColumns)
      .eq("yacht_id", yachtId)
      .order("created_at", { ascending: false }),
    service
      .from("yacht_checklists")
      .select("*, yacht_checklist_items (*)")
      .eq("yacht_id", yachtId)
      .or(
        `status.neq.completed,status.is.null,completed_at.is.null,completed_at.gte.${retentionCutoff}`,
      )
      .order("created_at", { ascending: false }),
  ]);

  if (rosterResponse.error) {
    logCrewDataError("crew_roster_load_failed", rosterResponse.error, yachtId);
    return apiFailure("The crew roster could not be loaded.", 500);
  }
  if (checklistResponse.error) {
    logCrewDataError("checklist_load_failed", checklistResponse.error, yachtId);
    return apiFailure("Yacht checklists could not be loaded.", 500);
  }

  const checklists = await signChecklistTaskPhotoUrls(
    service,
    await withCompletedByNames(
      service,
      (checklistResponse.data || []) as Checklist[],
    ),
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );

  const operatorPosition = getDefaultPositionForAccountType("owner");
  return privateNextResponse.json({
    ok: true,
    yacht: {
      id: yacht.id,
      name: yacht.name || "Yacht",
      model: yacht.model || "",
      flag: yacht.flag || "",
    },
    // Nobody's profile is shown before they accept the invitation.
    crew: (rosterResponse.data || []).map((membership) =>
      isActive(membership.status)
        ? membership
        : { ...membership, crew_profiles: null },
    ),
    checklists,
    operator: {
      position: operatorPosition,
      department: getDepartmentByPosition(operatorPosition),
      role: "owner",
      is_yacht_owner: true,
    },
  });
}

/** Changes a crew member's position on this yacht. Names stay theirs. */
export async function PATCH(request: Request, context: RouteContext) {
  const yachtId = (await context.params).id.trim().toLowerCase();
  if (!isCanonicalUuid(yachtId)) return yachtNotFound();

  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { user, service } = member;

  const body = await readMemberJson(request, maximumCrewUpdateRequestBytes);
  if ("response" in body) return body.response;

  const membershipId = cleanText(body.value.membershipId).toLowerCase();
  if (!isCanonicalUuid(membershipId)) {
    return apiFailure("Crew membership is required.", 400);
  }
  const position = getPosition(cleanText(body.value.position));
  if (!position) return apiFailure("Select a valid yacht position.", 400);

  const access = await loadOwnedYacht(service, yachtId, user.id);
  if ("response" in access) return access.response;

  const { data: updated, error } = await service
    .from("yacht_crew_memberships")
    .update({ position: position.title, department: position.department })
    .eq("id", membershipId)
    .eq("yacht_id", yachtId)
    .select("id")
    .maybeSingle();

  if (error) {
    logCrewDataError("crew_position_update_failed", error, yachtId);
    return apiFailure("The yacht position could not be saved.", 500);
  }
  if (!updated) {
    return apiFailure("Crew member not found on this yacht.", 404);
  }

  return privateNextResponse.json({
    ok: true,
    crew: {
      membership_id: membershipId,
      position: position.title,
      department: position.department,
    },
  });
}

// Membership rows do not prove management authority, so the roster and its
// personal details stay with the registered yacht owner.
async function loadOwnedYacht(
  service: SupabaseClient,
  yachtId: string,
  userId: string,
) {
  const { data: yacht, error } = await service
    .from("yachts")
    .select("id,owner_id,name,model,flag")
    .eq("id", yachtId)
    .maybeSingle();

  if (error) {
    logCrewDataError("yacht_lookup_failed", error, yachtId);
    return { response: apiFailure("Yacht access could not be verified.", 500) };
  }
  if (!yacht) return { response: yachtNotFound() };
  if (yacht.owner_id !== userId) {
    return {
      response: apiFailure(
        "Only the registered yacht owner can manage this crew roster.",
        403,
      ),
    };
  }
  return { yacht };
}

/**
 * completed_by holds the member's account id; people need to read a name.
 * Older records may already hold readable text, which is kept as it is.
 */
async function withCompletedByNames(
  service: SupabaseClient,
  checklists: Checklist[],
) {
  const userIds = new Set<string>();
  for (const checklist of checklists) {
    for (const item of checklist.yacht_checklist_items || []) {
      if (item.completed_by && isCanonicalUuid(item.completed_by)) {
        userIds.add(item.completed_by);
      }
    }
  }

  const names = new Map<string, string>();
  if (userIds.size) {
    const { data, error } = await service
      .from("profiles")
      .select("id,full_name")
      .in("id", [...userIds]);
    if (error) console.error("[yacht-crew-data]", { event: "names_failed" });
    for (const profile of data || []) {
      const name = cleanText(profile.full_name);
      if (name) names.set(profile.id, name);
    }
  }

  return checklists.map((checklist) => ({
    ...checklist,
    yacht_checklist_items: (checklist.yacht_checklist_items || []).map(
      (item) => ({
        ...item,
        completed_by_name: item.completed_by
          ? isCanonicalUuid(item.completed_by)
            ? names.get(item.completed_by) || null
            : item.completed_by
          : null,
      }),
    ),
  }));
}

function yachtNotFound() {
  return apiFailure("Yacht not found.", 404);
}

function isActive(status: unknown) {
  return cleanText(status).toLowerCase() === "active";
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function logCrewDataError(
  event: string,
  error: { code?: string },
  yachtId: string,
) {
  console.error("[yacht-crew-data]", {
    event,
    yachtId,
    code: error.code || undefined,
  });
}
