/**
 * What a member has in front of them when writing to, blocking or reporting
 * somebody. A page never learns the number of an account; the database finds
 * out who is meant.
 */
export const subjectKinds = [
  "conversation",
  /** The code of an invitation this member received. */
  "invitation",
  /** A yacht this member works on: its captain. */
  "captain",
  /** A place on an own yacht: the person who has it. */
  "crew_member",
] as const;

export type SubjectKind = (typeof subjectKinds)[number];

export type MemberSubject = { kind: SubjectKind; id: string };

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

export type MemberBlock = {
  id: string;
  /** The person as this member met them. The name can be empty. */
  knownAs: { name: string };
  since: string;
};
