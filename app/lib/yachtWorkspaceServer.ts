import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { canManageYachts } from "./marketplaceCapabilities";
import { loadOrEnsureMarketplaceEntitlement } from "./marketplaceEntitlementsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  refusedWordsFailure,
} from "./memberRequestServer";
import { readPhotoFile } from "./photoFileServer";
import { photoLink } from "./photoLinksServer";
import { privateNextResponse } from "./privateApiResponse";
import { hasRefusedWords } from "./refusedWords";
import { noteFailure } from "./siteErrorsServer";
import {
  authenticateYachtOwner,
  ownedYachtColumns,
  type OwnedYacht,
} from "./yachtOwnerServer";
import {
  isYachtPhotoPath,
  parseYachtWorkspaceDetails,
  type YachtWorkspaceCard,
} from "./yachtWorkspace";
import {
  readYachtWorkspaceForm,
  YachtWorkspaceRequestError,
} from "./yachtWorkspaceRequest";

const photoBucket = "yacht-photos";

/** The yachts of this account, and whether it may add another one. */
export async function listYachts(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`yachts:read:${user.id}`, 120, 600_000);
  if (limited) return limited;

  const [yachts, yachtAccount] = await Promise.all([
    service
      .from("yachts")
      .select(ownedYachtColumns)
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(25),
    isYachtAccount(service, user.id),
  ]);
  if (yachts.error) return databaseFailure(yachts.error);
  return privateNextResponse.json({
    ok: true,
    yachts: yachtCards(yachts.data as unknown as OwnedYacht[]),
    // Without an answer about the account the button stays: saving asks again.
    canAddYacht: yachtAccount !== false,
  });
}

export async function addYacht(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = savingLimit(user.id);
  if (limited) return limited;

  const yachtAccount = await isYachtAccount(service, user.id);
  if (yachtAccount === null) return unavailable();
  if (!yachtAccount) {
    return apiFailure(
      "Only captain, owner and management accounts can add a yacht.",
      403,
      "yacht_account_required",
    );
  }
  return saveYacht(request, service, user.id, null);
}

export async function changeYacht(request: Request, yachtId: string) {
  const owner = await authenticateYachtOwner(request, yachtId);
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;
  return (
    savingLimit(user.id) || (await saveYacht(request, service, user.id, yacht))
  );
}

export function yachtCards(rows: OwnedYacht[]): YachtWorkspaceCard[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name || "",
    yachtType: row.yacht_type || null,
    model: row.model || null,
    crewSize: row.crew_size ?? null,
    flag: row.flag || null,
    photoUrl: isYachtPhotoPath(row.photo_path, row.owner_id, row.id)
      ? photoLink(photoBucket, row.photo_path) || null
      : null,
  }));
}

/** Stores a yacht together with its photo. No photo stays without a yacht. */
async function saveYacht(
  request: Request,
  service: SupabaseClient,
  ownerId: string,
  existing: OwnedYacht | null,
) {
  const id = existing?.id || crypto.randomUUID();
  let unusedPhoto: string | null = null;
  try {
    const form = await readYachtWorkspaceForm(request);
    const details = parseYachtWorkspaceDetails(
      Object.fromEntries(form),
      existing?.flag,
    );
    if (!details.ok) return apiFailure(details.error, 400, details.code);
    const file = form.get("photo");
    const removePhoto = form.get("removePhoto") === "true";
    if (file !== null && !(file instanceof File)) {
      return apiFailure(
        "Choose an image file for the yacht photo.",
        400,
        "invalid_photo",
      );
    }
    if (file && removePhoto) {
      return apiFailure(
        "Choose a replacement photo or remove the existing photo.",
        400,
        "invalid_photo",
      );
    }
    if (file) {
      const photo = await readPhotoFile(file);
      if ("error" in photo) {
        return apiFailure(photo.error, photo.status, photo.code);
      }
      unusedPhoto = `${ownerId}/${id}/${crypto.randomUUID()}.webp`;
      const upload = await service.storage
        .from(photoBucket)
        .upload(unusedPhoto, photo.picture, {
          contentType: "image/webp",
          upsert: false,
          cacheControl: "3600",
        });
      if (upload.error) {
        logFailure("photo_upload_failed", upload.error, id);
        return apiFailure(
          "The photo could not be uploaded. Please try again.",
          502,
          "photo_upload_failed",
        );
      }
    }

    const formerPhoto = existing?.photo_path || null;
    const { name, yachtType, model, crewSize, flag } = details.value;
    const fields = {
      name,
      yacht_type: yachtType,
      model,
      crew_size: crewSize,
      flag,
      photo_path: unusedPhoto || (removePhoto ? null : formerPhoto),
    };
    const saved = existing
      ? await updateYacht(service, existing, fields)
      : await service
          .from("yachts")
          .insert({ ...fields, id, owner_id: ownerId })
          .select(ownedYachtColumns)
          .single();
    if (saved.error) return databaseFailure(saved.error);
    if (!saved.data) {
      return apiFailure(
        "This yacht was updated elsewhere. Reload it and try again.",
        409,
        "yacht_changed",
      );
    }
    unusedPhoto = null;
    if (
      formerPhoto !== fields.photo_path &&
      isYachtPhotoPath(formerPhoto, ownerId, id)
    ) {
      await removePhotoFile(service, formerPhoto, id);
    }
    const [yacht] = yachtCards([saved.data as unknown as OwnedYacht]);
    return privateNextResponse.json(
      { ok: true, yacht },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof YachtWorkspaceRequestError) {
      return apiFailure(error.message, error.status, error.code);
    }
    logFailure("yacht_save_failed", error, id);
    return apiFailure(
      "Your yacht could not be saved. Please try again.",
      500,
      "save_failed",
    );
  } finally {
    if (unusedPhoto) await removePhotoFile(service, unusedPhoto, id);
  }
}

/** Changes nothing when another window saved a new photo in the meantime. */
function updateYacht(
  service: SupabaseClient,
  existing: OwnedYacht,
  fields: Record<string, unknown>,
) {
  const change = service
    .from("yachts")
    .update(fields)
    .eq("id", existing.id)
    .eq("owner_id", existing.owner_id);
  return (
    existing.photo_path === null
      ? change.is("photo_path", null)
      : change.eq("photo_path", existing.photo_path)
  )
    .select(ownedYachtColumns)
    .maybeSingle();
}

/** Null when the account type could not be read. */
async function isYachtAccount(service: SupabaseClient, userId: string) {
  const result = await loadOrEnsureMarketplaceEntitlement(service, userId);
  if (!result.ok || !result.entitlement) {
    logFailure("account_role_failed", result.ok ? null : result.error);
    return null;
  }
  return canManageYachts(result.entitlement.role);
}

async function removePhotoFile(
  service: SupabaseClient,
  path: string,
  yachtId: string,
) {
  try {
    const { error } = await service.storage.from(photoBucket).remove([path]);
    if (error) logFailure("photo_cleanup_failed", error, yachtId);
  } catch (error) {
    logFailure("photo_cleanup_failed", error, yachtId);
  }
}

function savingLimit(userId: string) {
  return memberRateLimit(`yachts:save:${userId}`, 30, 600_000);
}

function databaseFailure(error: { code?: string }) {
  if (hasRefusedWords(error)) return refusedWordsFailure();
  if (error.code === "54000") {
    return apiFailure(
      "You can add up to 25 yachts to your workspace.",
      409,
      "yacht_limit",
    );
  }
  logFailure("yacht_database_failed", error);
  return unavailable();
}

function unavailable() {
  return apiFailure(
    "Your yacht workspace could not be updated. Please try again.",
    503,
    "unavailable",
  );
}

function logFailure(event: string, error: unknown, yachtId?: string) {
  noteFailure("yacht-workspace", event, error, { yachtId });
}
