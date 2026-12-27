export const crewDiscoveryNotesPrefix = "__BLUDECK_FIND_CREW__";

export const crewDirectoryAvailabilityStatuses = [
  "Available",
  "In 1 week",
  "In 1 month",
  "Open to offers",
] as const;

export const crewAvailabilityStatuses = [
  ...crewDirectoryAvailabilityStatuses,
  "Not available",
] as const;

export type CrewAvailabilityStatus = (typeof crewAvailabilityStatuses)[number];

export const crewEmploymentTypes = [
  "Permanent",
  "Seasonal",
  "Rotational",
  "Temporary",
  "Delivery",
] as const;

export const crewPreferredLocations = [
  "Mediterranean",
  "Caribbean",
  "United States",
  "Middle East",
  "Northern Europe",
  "Worldwide",
] as const;

export type CrewDiscoverySettings = {
  discoverable: boolean;
  availabilityStatus: CrewAvailabilityStatus;
  preferredLocations: string[];
  employmentTypes: string[];
  contactVisibility: "request_only" | "hidden";
};

export const defaultCrewDiscoverySettings: CrewDiscoverySettings = {
  discoverable: true,
  availabilityStatus: "Available",
  preferredLocations: [],
  employmentTypes: [],
  contactVisibility: "request_only",
};

export function isCrewVisibleInDirectory(
  value: Pick<CrewDiscoverySettings, "availabilityStatus"> | string,
) {
  const availabilityStatus = normalizeAvailabilityStatus(
    typeof value === "string" ? value : value.availabilityStatus,
  );
  return availabilityStatus !== "Not available";
}

/**
 * Availability an employer sees for an applicant: what the member says today.
 * A member who was already hidden from Find Crew when they applied is open to
 * this role, so only a later change to Not available is reported as such.
 */
export function applicantAvailabilityStatus({
  currentNotes,
  notesAtApplication,
}: {
  currentNotes?: string | null;
  notesAtApplication?: string | null;
}): CrewAvailabilityStatus {
  const current = parseCrewDiscoverySettings(
    currentNotes ?? notesAtApplication,
  ).availabilityStatus;
  if (current !== "Not available") return current;

  const changedAfterApplying =
    typeof notesAtApplication === "string" &&
    parseCrewDiscoverySettings(notesAtApplication).availabilityStatus !==
      "Not available";
  return changedAfterApplying ? "Not available" : "Open to offers";
}

export function parseCrewDiscoverySettings(notes?: string | null): CrewDiscoverySettings {
  const { settings } = splitCrewDiscoveryNotes(notes);
  return settings;
}

export function writeCrewDiscoverySettings(
  notes: string | null | undefined,
  nextSettings: CrewDiscoverySettings,
) {
  const { remainder } = splitCrewDiscoveryNotes(notes);
  const normalized = normalizeCrewDiscoverySettings(nextSettings);
  const encoded = `${crewDiscoveryNotesPrefix}${JSON.stringify(normalized)}`;
  return remainder ? `${encoded}\n${remainder}` : encoded;
}

export function stripCrewDiscoverySettings(notes?: string | null) {
  return splitCrewDiscoveryNotes(notes).remainder;
}

function splitCrewDiscoveryNotes(notes?: string | null): {
  settings: CrewDiscoverySettings;
  remainder: string;
} {
  const value = typeof notes === "string" ? notes.trim() : "";
  if (!value.startsWith(crewDiscoveryNotesPrefix)) {
    return {
      settings: { ...defaultCrewDiscoverySettings },
      remainder: value,
    };
  }

  const firstLineBreak = value.indexOf("\n");
  const encoded =
    firstLineBreak === -1
      ? value.slice(crewDiscoveryNotesPrefix.length)
      : value.slice(crewDiscoveryNotesPrefix.length, firstLineBreak);
  const remainder = firstLineBreak === -1 ? "" : value.slice(firstLineBreak + 1).trim();

  try {
    return {
      settings: normalizeCrewDiscoverySettings(
        JSON.parse(encoded) as Partial<CrewDiscoverySettings>,
      ),
      remainder,
    };
  } catch {
    return {
      settings: { ...defaultCrewDiscoverySettings },
      remainder,
    };
  }
}

function normalizeCrewDiscoverySettings(
  value?: Partial<CrewDiscoverySettings> | null,
): CrewDiscoverySettings {
  const availabilityStatus = normalizeAvailabilityStatus(
    value?.availabilityStatus,
  );

  return {
    discoverable: true,
    availabilityStatus,
    preferredLocations: cleanAllowedList(value?.preferredLocations, crewPreferredLocations),
    employmentTypes: cleanAllowedList(value?.employmentTypes, crewEmploymentTypes),
    contactVisibility: "request_only",
  };
}

export function isCrewAvailabilityStatus(
  value: unknown,
): value is CrewAvailabilityStatus {
  return crewAvailabilityStatuses.includes(value as CrewAvailabilityStatus);
}

function normalizeAvailabilityStatus(value: unknown): CrewAvailabilityStatus {
  if (isCrewAvailabilityStatus(value)) return value;

  const legacyStatuses: Record<string, CrewAvailabilityStatus> = {
    "Available now": "Available",
    "Available soon": "In 1 week",
    "Currently employed": "Not available",
  };

  return typeof value === "string" && legacyStatuses[value]
    ? legacyStatuses[value]
    : defaultCrewDiscoverySettings.availabilityStatus;
}

function cleanAllowedList(
  value: unknown,
  allowed: readonly string[],
) {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => allowed.includes(item)),
    ),
  ).slice(0, 8);
}
