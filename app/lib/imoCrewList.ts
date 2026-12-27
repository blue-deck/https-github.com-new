export const IMO_CREW_LIST_MAX_ROWS = 200;
export const IMO_CREW_LIST_MAX_FIELD_LENGTH = 120;
export const IMO_CREW_LIST_MAX_FILE_BYTES = 1_048_576;

export type ImoCrewRow = {
  id: string;
  fullName: string;
  rank: string;
  nationality: string;
  dateOfBirth: string;
  placeOfBirth: string;
  gender: string;
  documentType: string;
  documentNumber: string;
  documentExpiry: string;
};

export type ImoCrewListDraft = {
  version: 1;
  yachtId: string;
  voyage: {
    shipName: string;
    imoNumber: string;
    callSign: string;
    voyageNumber: string;
    portOfArrivalDeparture: string;
    arrivalDepartureDate: string;
    flagState: string;
    lastPort: string;
    masterName: string;
    declarationDate: string;
    movement: "arrival" | "departure";
  };
  crew: ImoCrewRow[];
};

const rowFields = [
  "fullName",
  "rank",
  "nationality",
  "dateOfBirth",
  "placeOfBirth",
  "gender",
  "documentType",
  "documentNumber",
  "documentExpiry",
] as const;

const voyageFields = [
  "shipName",
  "imoNumber",
  "callSign",
  "voyageNumber",
  "portOfArrivalDeparture",
  "arrivalDepartureDate",
  "flagState",
  "lastPort",
  "masterName",
  "declarationDate",
] as const;

const dateFields = new Set<string>([
  "dateOfBirth",
  "documentExpiry",
  "arrivalDepartureDate",
  "declarationDate",
]);

// These fields are single-line form values. Control and direction-override
// characters must not be able to disguise a document number or date on export.
const unsafeCharacters = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/u;
const unsafeCharactersGlobal = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/gu;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function sourceText(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value.replace(unsafeCharactersGlobal, " ").trim())
    .slice(0, IMO_CREW_LIST_MAX_FIELD_LENGTH)
    .join("");
}

function sourceDate(value: unknown): string {
  const text = sourceText(value);
  return isDate(text) ? text : "";
}

function sourceName(value: unknown): string {
  const name = sourceText(value);
  return name.includes("@") ? "" : name;
}

export function capitalizeImoField(value: string): string {
  return value.replace(/\S/u, (character) => character.toLocaleUpperCase("en"));
}

export function normalizeImoGender(value: string): string {
  const gender = value.normalize("NFC").trim().toLocaleLowerCase("tr-TR");
  if (["male", "man", "m", "erkek"].includes(gender)) return "M";
  if (["female", "woman", "f", "kadın", "kadin"].includes(gender)) return "F";
  return "";
}

function fieldText(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    Array.from(value).length > IMO_CREW_LIST_MAX_FIELD_LENGTH ||
    unsafeCharacters.test(value)
  ) {
    throw new Error(`Invalid crew list field: ${field}.`);
  }
  const text = value.trim();
  if (dateFields.has(field) && text !== "" && !isDate(text)) {
    throw new Error(`Invalid crew list date: ${field}. Use YYYY-MM-DD.`);
  }
  return text;
}

function newRowId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `crew-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Ties a row to the person on board, so the list can follow the crew. */
export function imoCrewRowId(crewProfileId: unknown) {
  const id = sourceText(crewProfileId).toLowerCase();
  return /^[0-9a-f-]{36}$/.test(id) ? `crew-${id}` : "";
}

export function createEmptyImoCrewRow(): ImoCrewRow {
  return {
    id: newRowId(),
    fullName: "",
    rank: "",
    nationality: "",
    dateOfBirth: "",
    placeOfBirth: "",
    gender: "",
    documentType: "",
    documentNumber: "",
    documentExpiry: "",
  };
}

export function createImoCrewListDraft(
  yachtId: string,
  yacht: unknown,
  crew: unknown[],
): ImoCrewListDraft {
  const yachtRecord = record(yacht) ?? {};
  const activeCrew = crew
    .map(record)
    .filter((member): member is Record<string, unknown> =>
      typeof member?.status === "string" && member.status.trim().toLowerCase() === "active",
    );

  if (activeCrew.length > IMO_CREW_LIST_MAX_ROWS) {
    throw new Error(`A crew list can contain at most ${IMO_CREW_LIST_MAX_ROWS} people.`);
  }

  const rows = activeCrew.map((member) => {
    const profile = record(member.crew_profiles) ?? {};
    const documentExpiry = sourceDate(profile.passport_expiry);
    const row = createEmptyImoCrewRow();
    return {
      ...row,
      id: imoCrewRowId(member.crew_profile_id) || row.id,
      fullName: sourceName(profile.full_name),
      rank: sourceText(member.position) || sourceText(profile.current_position),
      nationality: sourceText(profile.nationality),
      dateOfBirth: sourceDate(profile.date_of_birth),
      gender: normalizeImoGender(sourceText(profile.gender)),
      documentType: documentExpiry ? "Passport" : "",
      documentExpiry,
    };
  });

  const master = activeCrew.find((member) => {
    const profile = record(member.crew_profiles) ?? {};
    const rank = sourceText(member.position) || sourceText(profile.current_position);
    return /^(captain|master)$/i.test(rank) && sourceName(profile.full_name) !== "";
  });

  return {
    version: 1,
    yachtId: fieldText(yachtId, "yachtId"),
    voyage: {
      shipName: sourceText(yachtRecord.name),
      imoNumber: sourceText(yachtRecord.imo_number),
      callSign: sourceText(yachtRecord.call_sign),
      voyageNumber: "",
      portOfArrivalDeparture: "",
      arrivalDepartureDate: "",
      flagState: sourceText(yachtRecord.flag),
      lastPort: "",
      masterName: sourceName(record(master?.crew_profiles)?.full_name),
      declarationDate: "",
      movement: "arrival",
    },
    crew: rows,
  };
}

/** Names and places start with a capital letter, as on the printed form. */
export function presentImoCrewListDraft(draft: ImoCrewListDraft): ImoCrewListDraft {
  const voyage = { ...draft.voyage };
  for (const field of voyageFields) {
    if (!dateFields.has(field)) voyage[field] = capitalizeImoField(voyage[field]);
  }
  const crew = draft.crew.map((source) => {
    const row = { ...source, gender: normalizeImoGender(source.gender) };
    for (const field of rowFields) {
      if (field !== "gender" && !dateFields.has(field)) {
        row[field] = capitalizeImoField(row[field]);
      }
    }
    return row;
  });
  return { ...draft, voyage, crew };
}

/** People who are on board but not on the list. */
export function imoRowsToAdd(draft: ImoCrewListDraft, onBoard: ImoCrewListDraft) {
  const listed = new Set(draft.crew.map((row) => row.id));
  return onBoard.crew.filter((row) => !listed.has(row.id));
}

/** What the crew profile says differently today; null when there is nothing. */
export function newerImoDetails(
  row: ImoCrewRow,
  onBoard: ImoCrewListDraft,
): Partial<ImoCrewRow> | null {
  const profile = onBoard.crew.find((member) => member.id === row.id);
  if (!profile) return null;
  const newer: Partial<ImoCrewRow> = {};
  for (const field of rowFields) {
    if (profile[field] && profile[field] !== row[field]) newer[field] = profile[field];
  }
  return Object.keys(newer).length ? newer : null;
}

/** Fills in what is still blank; what somebody typed stays. */
export function fillImoBlanks(
  row: ImoCrewRow,
  onBoard: ImoCrewListDraft,
): ImoCrewRow {
  const newer = newerImoDetails(row, onBoard);
  if (!newer) return row;
  const blanks = Object.entries(newer).filter(
    ([field]) => !row[field as keyof ImoCrewRow],
  );
  return blanks.length ? { ...row, ...Object.fromEntries(blanks) } : row;
}

/** Text from another program can bring characters nobody can see. */
export function cleanImoField(value: string): string {
  return capitalizeImoField(value.replace(unsafeCharactersGlobal, " "));
}

export function parseImoCrewListDraft(text: string, yachtId: string): ImoCrewListDraft {
  if (
    typeof text !== "string" ||
    text.length > IMO_CREW_LIST_MAX_FILE_BYTES ||
    new TextEncoder().encode(text).byteLength > IMO_CREW_LIST_MAX_FILE_BYTES
  ) {
    throw new Error("The crew list file is too large.");
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(text);
  } catch {
    throw new Error("The crew list file must contain valid JSON.");
  }
  const input = record(decoded);
  if (!input || input.version !== 1) {
    throw new Error("This crew list file format is not supported.");
  }
  const importedYachtId = fieldText(input.yachtId, "yachtId");
  if (!importedYachtId || importedYachtId !== yachtId) {
    throw new Error("This crew list belongs to a different yacht.");
  }
  const voyageInput = record(input.voyage);
  if (
    !voyageInput ||
    (voyageInput.movement !== "arrival" && voyageInput.movement !== "departure") ||
    !Array.isArray(input.crew) ||
    input.crew.length > IMO_CREW_LIST_MAX_ROWS
  ) {
    throw new Error("The crew list has an invalid voyage or crew collection.");
  }

  const voyage = { movement: voyageInput.movement } as ImoCrewListDraft["voyage"];
  for (const field of voyageFields) {
    voyage[field] = fieldText(voyageInput[field], field);
  }

  const usedIds = new Set<string>();
  const crew = input.crew.map((value) => {
    const rowInput = record(value);
    if (!rowInput) throw new Error("The crew list contains an invalid crew member.");
    const row = createEmptyImoCrewRow();
    const inputId = rowInput.id;
    if (
      typeof inputId === "string" &&
      /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/.test(inputId) &&
      !usedIds.has(inputId)
    ) {
      row.id = inputId;
    }
    while (usedIds.has(row.id)) row.id = newRowId();
    usedIds.add(row.id);
    for (const field of rowFields) {
      row[field] = fieldText(rowInput[field], field);
    }
    row.gender = normalizeImoGender(row.gender);
    return row;
  });

  // Build a fresh, allowlisted object: extra properties from a local file must
  // never become application state, even when the declared version matches.
  return { version: 1, yachtId: importedYachtId, voyage, crew };
}

/** Named after the yacht, without characters a file system refuses. */
export function getImoCrewListFilename(yachtName: string): string {
  const shipName = Array.from(yachtName
    .normalize("NFC")
    .replace(unsafeCharactersGlobal, " ")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.-]+|[\s.]+$/g, ""))
    .slice(0, 48)
    .join("")
    .replace(/[\s.]+$/g, "") || "Yacht";
  return `${shipName} IMO Crew List - Created by bluedeck.app.pdf`;
}
