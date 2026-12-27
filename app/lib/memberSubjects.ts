/**
 * What a member has in front of them when writing to, blocking or reporting
 * somebody. A page never learns the number of an account; the database finds
 * out who is meant.
 */
export const subjectKinds = [
  /** A Crew ID. */
  "crew",
  /** A job post; its employer is not named. */
  "job",
  /** An application at an own job post. */
  "application",
  "conversation",
  /** The code of an invitation this member received. */
  "invitation",
  /** An own team link or request. */
  "team",
  /** A yacht this member works on: its captain. */
  "captain",
  /** A place on an own yacht: the person who has it. */
  "crew_member",
] as const;

export type SubjectKind = (typeof subjectKinds)[number];

export type MemberSubject = {
  kind: SubjectKind;
  id: string;
  /** One of several people who applied together. */
  memberId?: string;
};

export const reportReasons = [
  "spam",
  "fraud",
  "inappropriate",
  "harassment",
  "false_information",
  "other",
] as const;

export type ReportReason = (typeof reportReasons)[number];

export const reportNoteLimit = 1_000;

/** How a member knows somebody they blocked. */
export type KnownAs =
  | { kind: "crew"; crewId: string; position: string | null }
  | { kind: "job"; title: string; number: string }
  | { kind: "person"; name: string };

export type MemberBlock = { id: string; knownAs: KnownAs; since: string };
