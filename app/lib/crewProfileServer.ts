import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  certificateCategory,
  cvCertificates,
  sortCertificates,
} from "./crewCertificates";
import {
  parseCrewDiscoverySettings,
  writeCrewDiscoverySettings,
} from "./crewDiscovery";
import { signCrewDocuments } from "./crewDocumentStorage";
import { otherWorkExperienceMarker } from "./crewExperience";
import type {
  CrewCertificateEntry,
  CrewCv,
  CrewDetails,
  CrewExperience,
  CrewExperienceEntry,
  CrewLanguage,
  CrewProfile,
  CrewProfileChanges,
} from "./crewProfile";
import { describeProfileCompletion } from "./crewProfileCompletion";
import type { EligiblePublicCrewContext } from "./findCrewData";
import { crewPhotoLink } from "./photoLinksServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

type Row = Record<string, unknown>;

const profileColumns =
  "id,user_id,public_crew_id,full_name,profile_photo_url,current_position,location,nationality,date_of_birth,gender,marital_status,height_cm,weight_kg,smoker,visible_tattoos,phone,email,bio,languages,personal_skills,personal_characteristics,seeking_positions,work_preferences,notes";
const experienceColumns =
  "id,yacht_name,position,start_date,end_date,yacht_type,yacht_program,yacht_size,location,description,photo_url,references_on_request";
const referenceColumns = "crew_experience_id,name,role,phone,email";
const certificateColumns =
  "id,document_type,expiry_date,no_expiry,show_on_cv,file_url";

/** A profile as its owner sees it. */
export async function loadCrewProfile(
  service: SupabaseClient,
  profileId: string,
): Promise<CrewProfile> {
  const [profile, experiences, references, papers] = await Promise.all([
    service
      .from("crew_profiles")
      .select(profileColumns)
      .eq("id", profileId)
      .single(),
    loadExperiences(service, profileId),
    loadReferences(service, profileId),
    service
      .from("crew_documents")
      .select(certificateColumns)
      .eq("crew_profile_id", profileId),
  ]);
  if (profile.error) throw profile.error;
  if (experiences.error) throw experiences.error;
  if (references.error) throw references.error;
  if (papers.error) throw papers.error;

  const row: Row = profile.data;
  const photoOf = (value: unknown) =>
    crewPhotoLink(value, [row.id, row.user_id]);
  const signed = await signCrewDocuments(
    service,
    papers.data,
    profileId,
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  return {
    id: profileId,
    ...crewDetails(row, photoOf),
    experiences: crewExperiences(experiences.data, references.data, photoOf),
    availability: parseCrewDiscoverySettings(text(row.notes))
      .availabilityStatus,
    completion: describeProfileCompletion({
      profile: row,
      experiences: experiences.data,
    }),
    certificates: sortCertificates(
      signed.map((paper) => ({
        id: paper.id as string,
        ...certificate(paper),
        onCv: paper.show_on_cv === true,
        hasFile: paper.has_file,
        file: paper.file_url,
      })),
    ),
  };
}

/**
 * The full CV with the name, the contact details and all photos of somebody.
 * The caller has asked canViewCrewCv first, and crewCvReleasesDateOfBirth for
 * the day of birth.
 */
export async function loadCrewCv(
  { profile, serviceClient: service }: EligiblePublicCrewContext,
  { dateOfBirth }: { dateOfBirth: boolean },
): Promise<CrewCv> {
  const row = profile as Row;
  const profileId = text(row.id);
  const [experiences, references, papers, photos] = await Promise.all([
    loadExperiences(service, profileId),
    loadReferences(service, profileId).eq("show_on_cv", true),
    service
      .from("crew_documents")
      .select(certificateColumns)
      .eq("crew_profile_id", profileId)
      .eq("show_on_cv", true),
    service
      .from("crew_portfolio_photos")
      .select("image_url")
      .eq("crew_profile_id", profileId)
      .order("show_on_profile", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true }),
  ]);
  if (experiences.error) throw experiences.error;
  if (references.error) throw references.error;
  if (papers.error) throw papers.error;
  if (photos.error) throw photos.error;

  // Whoever may open a CV may lose that right soon, and its photos with it.
  const photoOf = (value: unknown) =>
    crewPhotoLink(value, [row.id, row.user_id], { brief: true });
  const details = crewDetails(row, photoOf);
  return {
    ...details,
    dateOfBirth: dateOfBirth ? details.dateOfBirth : "",
    experiences: crewExperiences(
      experiences.data,
      references.data,
      photoOf,
    ).map((experience) =>
      experience.referencesOnRequest
        ? { ...experience, references: [] }
        : experience,
    ),
    certificates: cvCertificates(papers.data.map(certificate)),
    photos: photos.data
      .map((photo) => photoOf(photo.image_url))
      .filter(Boolean),
  };
}

/** Changes some fields of a profile; false when there is none. */
export async function saveCrewProfile(
  service: SupabaseClient,
  userId: string,
  changes: CrewProfileChanges,
) {
  const row: Row = {};
  for (const [field, column] of Object.entries(columnOf)) {
    const value = changes[field as keyof typeof columnOf];
    if (value !== undefined) row[column] = value === "" ? null : value;
  }
  if (changes.position) row.current_positions = [changes.position];

  const { availability, employmentTypes, preferredRegions } = changes;
  if (availability || employmentTypes || preferredRegions) {
    const { data, error } = await service
      .from("crew_profiles")
      .select("notes")
      .eq("user_id", userId)
      .single();
    if (error) throw error;
    const before = parseCrewDiscoverySettings(data.notes);
    row.notes = writeCrewDiscoverySettings(data.notes, {
      ...before,
      availabilityStatus: availability ?? before.availabilityStatus,
      employmentTypes: employmentTypes ?? before.employmentTypes,
      preferredLocations: preferredRegions ?? before.preferredLocations,
    });
  }

  const { data, error } = await service.rpc("bluedeck_save_crew_profile", {
    p_user_id: userId,
    p_changes: row,
  });
  if (error) throw error;
  return data === true;
}

/**
 * Adds an experience or changes it, with everybody who can tell about it.
 * `photo` is a stored file, null to take the photo away, or undefined to keep
 * it. The answer is null for a record of somebody else.
 */
export async function saveCrewExperience(
  service: SupabaseClient,
  userId: string,
  id: string,
  { references, ...entry }: CrewExperienceEntry,
  photo: string | null | undefined,
): Promise<{ replacedPhoto: string | null } | null> {
  const onYacht = (value: string) => (entry.elsewhere ? null : value || null);
  const { data, error } = await service.rpc("bluedeck_save_crew_experience", {
    p_user_id: userId,
    p_experience_id: id,
    p_experience: {
      yacht_name: entry.name,
      position: entry.position,
      start_date: entry.startDate,
      end_date: entry.endDate || null,
      yacht_type: entry.elsewhere
        ? otherWorkExperienceMarker
        : entry.yachtType || null,
      yacht_program: onYacht(entry.yachtProgram),
      yacht_size: onYacht(entry.yachtSize),
      location: entry.location || null,
      description: entry.duties || null,
      references_on_request: entry.referencesOnRequest,
      ...(photo === undefined ? {} : { photo_url: photo }),
    },
    p_references: references.map((person) => ({
      name: person.name,
      role: person.role || null,
      phone: person.phone || null,
      email: person.email || null,
    })),
  });
  if (error) throw error;
  return data;
}

/** What somebody entered about a paper, as the database keeps it. */
export function certificateRow({
  name,
  validUntil,
  neverExpires,
  onCv,
}: CrewCertificateEntry) {
  return {
    document_type: name,
    category: certificateCategory(name) || "Other",
    expiry_date: neverExpires ? null : validUntil || null,
    no_expiry: neverExpires,
    show_on_cv: onCv,
  };
}

const columnOf = {
  name: "full_name",
  position: "current_position",
  location: "location",
  nationality: "nationality",
  dateOfBirth: "date_of_birth",
  gender: "gender",
  maritalStatus: "marital_status",
  heightCm: "height_cm",
  weightKg: "weight_kg",
  smoker: "smoker",
  visibleTattoos: "visible_tattoos",
  phone: "phone",
  email: "email",
  about: "bio",
  languages: "languages",
  skills: "personal_skills",
  strengths: "personal_characteristics",
  seekingPositions: "seeking_positions",
  workPreferences: "work_preferences",
} as const satisfies Partial<Record<keyof CrewProfileChanges, string>>;

function loadExperiences(service: SupabaseClient, profileId: string) {
  return service
    .from("crew_experiences")
    .select(experienceColumns)
    .eq("crew_profile_id", profileId);
}

function loadReferences(service: SupabaseClient, profileId: string) {
  return service
    .from("crew_references")
    .select(referenceColumns)
    .eq("crew_profile_id", profileId)
    .order("created_at", { ascending: true });
}

type PhotoOf = (value: unknown) => string;

function crewDetails(
  row: Row,
  photoOf: PhotoOf,
): Omit<CrewDetails, "experiences"> {
  const wishes = parseCrewDiscoverySettings(text(row.notes));
  return {
    crewId: text(row.public_crew_id),
    name: text(row.full_name),
    photo: photoOf(row.profile_photo_url),
    position: text(row.current_position),
    location: text(row.location),
    nationality: text(row.nationality),
    dateOfBirth: text(row.date_of_birth),
    gender: text(row.gender),
    maritalStatus: text(row.marital_status),
    heightCm: number(row.height_cm),
    weightKg: number(row.weight_kg),
    smoker: text(row.smoker),
    visibleTattoos: text(row.visible_tattoos),
    phone: text(row.phone),
    email: text(row.email),
    about: text(row.bio),
    languages: (row.languages || []) as CrewLanguage[],
    skills: words(row.personal_skills),
    strengths: words(row.personal_characteristics),
    seekingPositions: words(row.seeking_positions),
    employmentTypes: wishes.employmentTypes,
    preferredRegions: wishes.preferredLocations,
    workPreferences: words(row.work_preferences),
  };
}

function crewExperiences(
  rows: Row[],
  references: Row[],
  photoOf: PhotoOf,
): CrewExperience[] {
  return rows
    .map((row) => {
      const elsewhere = row.yacht_type === otherWorkExperienceMarker;
      return {
        id: text(row.id),
        elsewhere,
        name: text(row.yacht_name),
        position: text(row.position),
        startDate: text(row.start_date),
        endDate: text(row.end_date),
        yachtType: elsewhere ? "" : text(row.yacht_type),
        yachtProgram: text(row.yacht_program),
        yachtSize: text(row.yacht_size),
        location: text(row.location),
        duties: text(row.description),
        photo: photoOf(row.photo_url),
        referencesOnRequest: row.references_on_request === true,
        references: references
          .filter((person) => person.crew_experience_id === row.id)
          .map((person) => ({
            name: text(person.name),
            role: text(person.role),
            phone: text(person.phone),
            email: text(person.email),
          })),
      };
    })
    .sort(newestFirst);
}

/** What somebody does now comes first, then what ended last. */
function newestFirst(first: CrewExperience, second: CrewExperience) {
  const order = ({ endDate, startDate }: CrewExperience) =>
    `${endDate || "9999"} ${startDate}`;
  return order(second).localeCompare(order(first));
}

function certificate(row: Row) {
  return {
    name: text(row.document_type),
    validUntil: text(row.expiry_date),
    neverExpires: row.no_expiry === true,
  };
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function number(value: unknown) {
  return typeof value === "number" ? value : null;
}

function words(value: unknown) {
  return Array.isArray(value) ? value.map(text).filter(Boolean) : [];
}
