import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  crewCvMediaUrl,
  isUuid,
  otherWorkExperienceMarker,
  splitExperienceDescription,
  text,
  type CrewCvDocumentData,
  type CrewCvRow as Row,
  type CrewPortalGalleryData,
} from "./crewCvFormat";
import { cvCertificates } from "./crewCertificates";
import type { EligiblePublicCrewContext } from "./findCrewData";
import { cleanCvContactText, projectPublicCrewCvProfile } from "./publicCrewCv";
import {
  publicStringArray,
  redactPublicContactDetails,
  safeOwnedPublicMediaUrl,
} from "./publicCrewSafety";

export type { CrewCvDocumentData, CrewPortalGalleryData };

// Full Crew Portal / CV data. Callers must have passed canViewCrewCv first:
// this includes the crew member's full name, birth date and contact details.

export type CrewCvRelease = {
  // Only set from crewCvReleasesDateOfBirth (canViewCrewCv basis allowlist).
  dateOfBirth: boolean;
};

export async function loadCrewCvDocument(
  context: EligiblePublicCrewContext,
  release: CrewCvRelease = { dateOfBirth: false },
): Promise<CrewCvDocumentData | null> {
  const { crewId: cleanCrewId, serviceClient } = context;
  const profile = context.profile as Row;

  const profileId = String(profile.id);
  const [documentRes, experienceResult, referenceRes] = await Promise.all([
    serviceClient
      .from("crew_documents")
      .select("id,document_type,category,issuer,expiry_date,no_expiry")
      .eq("crew_profile_id", profileId)
      .eq("show_on_cv", true)
      .order("created_at", { ascending: false })
      .limit(500),
    loadPublicCvExperienceRows(serviceClient, profileId),
    serviceClient
      .from("crew_references")
      .select("id,name,role,vessel,company,phone,email,crew_experience_id")
      .eq("crew_profile_id", profileId)
      .eq("show_on_cv", true)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  if (documentRes.error || experienceResult.error || referenceRes.error) {
    return null;
  }

  // The birth date is withheld unless this viewer's access basis releases it.
  const { date_of_birth: dateOfBirth, ...projectedProfile } =
    projectPublicCrewCvProfile(profile, context.discovery);

  return {
    profile: {
      ...projectedProfile,
      ...(release.dateOfBirth === true && dateOfBirth
        ? { date_of_birth: dateOfBirth }
        : {}),
      public_crew_id: cleanCrewId,
      profile_photo_url: safeOwnedPublicMediaUrl(profile.profile_photo_url, [
        profileId,
        profile.user_id,
      ])
        ? crewCvMediaUrl(cleanCrewId, "avatar")
        : "",
    },
    documents: cvCertificates(documentRes.data || []).map((document) => ({
      id: text(document as Row, "id"),
      document_type: redactPublicContactDetails(document.document_type, 160),
      category: redactPublicContactDetails(document.category, 120),
      issuer: redactPublicContactDetails(document.issuer, 160),
      expiry_date: text(document as Row, "expiry_date"),
      no_expiry: document.no_expiry === true,
    })),
    experiences: experienceResult.rows.map((experience) =>
      publicExperienceRow(
        experience as Row,
        cleanCrewId,
        [profileId, profile.user_id],
      ),
    ),
    references: (referenceRes.data || []).map((reference) => ({
      id: text(reference as Row, "id"),
      crew_experience_id: text(reference as Row, "crew_experience_id"),
      name: cleanCvContactText(reference.name, 160),
      phone: cleanCvContactText(reference.phone, 80),
      email: cleanCvContactText(reference.email, 254),
      role: redactPublicContactDetails(reference.role, 120),
      vessel: redactPublicContactDetails(reference.vessel, 160),
      company: redactPublicContactDetails(reference.company, 160),
    })),
  };
}

const publicCvExperiencePageSize = 100;
const maximumPublicCvExperienceRows = 500;
const richPublicExperienceSelect =
  "id,yacht_name,yacht_type,yacht_program,yacht_size,location,position,start_date,end_date,description,photo_url";
const fallbackPublicExperienceSelect =
  "id,yacht_name,position,start_date,end_date,description,photo_url";

async function loadPublicCvExperienceRows(
  serviceClient: SupabaseClient,
  profileId: string,
): Promise<{ rows: Row[]; error: { message?: string } | null }> {
  const rows: Row[] = [];
  let offset = 0;
  let useFallbackSelect = false;

  while (rows.length < maximumPublicCvExperienceRows) {
    const requestedPageSize = Math.min(
      publicCvExperiencePageSize,
      maximumPublicCvExperienceRows - rows.length,
    );
    const selectedColumns: string = useFallbackSelect
      ? fallbackPublicExperienceSelect
      : richPublicExperienceSelect;
    const response = await serviceClient
      .from("crew_experiences")
      .select(selectedColumns)
      .eq("crew_profile_id", profileId)
      .order("start_date", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + requestedPageSize - 1);

    if (
      response.error &&
      !useFallbackSelect &&
      isLegacyPublicExperienceSchemaError(response.error)
    ) {
      useFallbackSelect = true;
      rows.length = 0;
      offset = 0;
      continue;
    }
    if (response.error) return { rows: [], error: response.error };

    const page = (response.data || []) as unknown as Row[];
    rows.push(...page);
    if (page.length < requestedPageSize) {
      return { rows, error: null };
    }
    offset += requestedPageSize;
  }

  return { rows, error: null };
}

function isLegacyPublicExperienceSchemaError(error: { message?: string }) {
  return /yacht_type|yacht_program|yacht_size|location|schema cache|column/i.test(
    error.message || "",
  );
}

function publicExperienceRow(
  row: Row,
  crewId: string,
  ownerIds: unknown[],
): Row {
  const parsedDescription = splitExperienceDescription(text(row, "description"));
  const experienceId = text(row, "id");
  const rawYachtType = text(row, "yacht_type") || parsedDescription.meta.yacht_type;
  const rawYachtProgram = text(row, "yacht_program") || parsedDescription.meta.yacht_program;
  const isOtherWork =
    rawYachtType === otherWorkExperienceMarker ||
    rawYachtProgram.toLowerCase() === "other work";
  const hasPhoto = Boolean(
    safeOwnedPublicMediaUrl(text(row, "photo_url"), ownerIds),
  );

  return {
    id: experienceId,
    experience_kind: isOtherWork ? "other" : "yacht",
    yacht_name: redactPublicContactDetails(text(row, "yacht_name"), 160),
    yacht_type: isOtherWork
      ? ""
      : redactPublicContactDetails(rawYachtType, 120),
    yacht_program: isOtherWork
      ? ""
      : redactPublicContactDetails(rawYachtProgram, 120),
    yacht_size: isOtherWork
      ? ""
      : redactPublicContactDetails(
          text(row, "yacht_size") || parsedDescription.meta.yacht_size,
          80,
        ),
    location: redactPublicContactDetails(
      text(row, "location") || parsedDescription.meta.location,
      160,
    ),
    position: redactPublicContactDetails(text(row, "position"), 120),
    start_date: text(row, "start_date"),
    end_date: text(row, "end_date"),
    description: redactPublicContactDetails(
      parsedDescription.description,
      4_000,
    ),
    photo_url:
      hasPhoto && isUuid(experienceId)
        ? crewCvMediaUrl(crewId, "experience", experienceId)
        : "",
  };
}

export async function loadCrewPortalGallery(
  context: EligiblePublicCrewContext,
): Promise<CrewPortalGalleryData | null> {
  const { crewId: cleanCrewId, serviceClient } = context;
  const profile = context.profile as Row;

  const { data: photos, error: photosError } = await serviceClient
    .from("crew_portfolio_photos")
    .select("id,image_url,created_at,location")
    .eq("crew_profile_id", String(profile.id))
    .not("image_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(100);

  if (photosError) return null;

  return {
    profile: {
      public_crew_id: cleanCrewId,
      full_name: redactPublicContactDetails(profile.full_name, 120) || "Crew Member",
      profile_photo_url: safeOwnedPublicMediaUrl(profile.profile_photo_url, [
        profile.id,
        profile.user_id,
      ])
        ? crewCvMediaUrl(cleanCrewId, "avatar")
        : "",
      current_position: redactPublicContactDetails(
        profile.current_position,
        120,
      ),
      current_positions: publicStringArray(
        profile.current_positions,
        18,
        120,
      ),
    },
    photos: (photos || [])
      .map((photo) => {
        const photoId = text(photo as Row, "id");
        const imageUrl =
          isUuid(photoId) &&
          safeOwnedPublicMediaUrl(photo.image_url, [profile.id, profile.user_id])
            ? crewCvMediaUrl(cleanCrewId, "portfolio", photoId)
            : "";
        return {
          id: photoId,
          imageUrl,
          order: gallerySortValue(photo as Row),
        };
      })
      .sort((first, second) => first.order - second.order)
      .filter((photo) => photo.imageUrl)
      .map(({ id, imageUrl }) => ({ id, imageUrl })),
  };
}


const galleryOrderPrefix = "__BLUDECK_GALLERY_ORDER__";

function gallerySortValue(photo: Row) {
  const location = text(photo, "location");
  if (location.startsWith(galleryOrderPrefix)) {
    const lineBreak = location.indexOf("\n");
    const orderText = location.slice(galleryOrderPrefix.length, lineBreak === -1 ? undefined : lineBreak).trim();
    const order = Number(orderText);
    if (Number.isFinite(order)) return order;
  }

  const createdAt = Date.parse(text(photo, "created_at"));
  return createdAt ? -createdAt : 0;
}

