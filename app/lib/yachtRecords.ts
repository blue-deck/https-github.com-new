/** Everything written down about a yacht that goes one and the same way. */
export const yachtRecordKinds = [
  "equipment",
  "service",
  "service-record",
  "item",
  "log",
  "expense",
] as const;
export type YachtRecordKind = (typeof yachtRecordKinds)[number];

/** What a photo can belong to. A plan has none; what was done has. */
export type PhotoOwner = {
  kind: Exclude<YachtRecordKind, "service"> | "work";
  id: string;
};

export const maximumRecordPhotos = 12;
/** So many can be added to a new entry right away. */
export const newRecordPhotos = 4;

export type RecordPhoto = {
  id: string;
  link: string;
  stage: "before" | "after";
  mayDelete: boolean;
};

/** Who wrote an entry, and what whoever looks at it may do with it. */
export type RecordWriter = {
  createdBy: string;
  createdAt: string;
  /** Empty while nobody has changed it since. */
  changedBy: string;
  changedAt: string;
  mayEdit: boolean;
  mayDelete: boolean;
};

export type YachtPerson = {
  profileId: string;
  name: string;
  position: string;
  /** Whoever added the yacht; that can also be an owner on the shore. */
  isCaptain: boolean;
};

/** What every page of a yacht knows about where it is and who looks at it. */
export type YachtPlaceOf = {
  yacht: { id: string; name: string };
  me: { profileId: string };
  isCaptain: boolean;
};
