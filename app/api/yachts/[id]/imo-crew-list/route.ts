import {
  IMO_CREW_LIST_MAX_FILE_BYTES,
  parseImoCrewListDraft,
  type ImoCrewListDraft,
} from "../../../../lib/imoCrewList";
import { loadCurrentImoCrewList } from "../../../../lib/imoCrewListServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import {
  authenticateYachtOwner,
  logYachtFailure,
  yachtNotFound,
} from "../../../../lib/yachtAccessServer";

type RouteContext = { params: Promise<{ id: string }> };

/** The saved crew list, and one freshly filled in from today's crew. */
export async function GET(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  try {
    const [current, stored] = await Promise.all([
      loadCurrentImoCrewList(service, yacht),
      service.rpc("bluedeck_read_imo_crew_list", {
        p_actor_user_id: user.id,
        p_yacht_id: yacht.id,
      }),
    ]);
    if (stored.error) throw stored.error;
    const saved = stored.data as {
      draft: unknown;
      revision: number;
      updated_at: string;
    } | null;
    return privateNextResponse.json({
      ok: true,
      current,
      saved: saved ? readDraft(saved.draft, yacht.id) : null,
      revision: saved?.revision || 0,
      updatedAt: saved?.updated_at || null,
    });
  } catch (error) {
    logYachtFailure("imo_list_load_failed", error, yacht.id);
    return apiFailure("The crew list could not be loaded.", 500);
  }
}

/** Saves the list unless another window saved a newer one first. */
export async function PUT(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  const limited = memberRateLimit(`imo-crew-list:${user.id}`, 240, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(
    request,
    IMO_CREW_LIST_MAX_FILE_BYTES + 1024,
  );
  if ("response" in body) return body.response;
  const draft = readDraft(body.value.draft, yacht.id);
  const revision = body.value.revision;
  if (
    !draft ||
    typeof revision !== "number" ||
    !Number.isInteger(revision) ||
    revision < 0
  ) {
    return apiFailure(
      "Check the crew list for characters or dates that cannot be used.",
      400,
      "invalid_list",
    );
  }

  const { data, error } = await service.rpc("bluedeck_save_imo_crew_list", {
    p_actor_user_id: user.id,
    p_yacht_id: yacht.id,
    p_draft: draft,
    p_expected_revision: revision,
  });
  if (error) {
    logYachtFailure("imo_list_save_failed", error, yacht.id);
    return apiFailure("The crew list could not be saved.", 500);
  }
  if (data?.ok === true) {
    return privateNextResponse.json({
      ok: true,
      revision: data.revision,
      updatedAt: data.updated_at,
    });
  }
  return data?.reason === "changed"
    ? apiFailure(
        "This crew list was changed in another window.",
        409,
        "list_changed",
      )
    : yachtNotFound();
}

function readDraft(value: unknown, yachtId: string): ImoCrewListDraft | null {
  try {
    return parseImoCrewListDraft(JSON.stringify(value), yachtId);
  } catch {
    return null;
  }
}
