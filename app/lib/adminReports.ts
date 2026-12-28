import type { ReportReason, SubjectKind } from "./memberSubjects";

/** What was reported, as it looked at that moment. */
export type ReportedContent = {
  crewId?: string;
  position?: string | null;
  location?: string | null;
  title?: string;
  number?: string;
  yacht?: string;
  text?: string | null;
  messages?: Array<{ from: "reported" | "reporter"; text: string; at: string }>;
};

export const reportOutcomes = [
  "no_problem",
  "content_removed",
  "account_suspended",
] as const;

export type ReportOutcome = (typeof reportOutcomes)[number];

/** A decision about a report, or taking a measure back. */
export const reportDecisions = [...reportOutcomes, "lift"] as const;

export type ReportDecision = (typeof reportDecisions)[number];

/** A report as an administrator sees it. */
export type AdminReport = {
  id: string;
  kind: SubjectKind;
  subjectId: string;
  reason: ReportReason;
  note: string;
  content: ReportedContent;
  createdAt: string;
  status: "open" | "closed";
  outcome: ReportOutcome | null;
  decidedAt: string | null;
  decisionNote: string;
  liftedAt: string | null;
  /** Null when this person has deleted the account since then. */
  reporter: string | null;
  person: {
    name: string;
    email: string;
    role: string | null;
    administrator: boolean;
    suspended: boolean;
    /** How many reports there are about this person in all. */
    reports: number;
  };
};

export type AdminReportList = { reports: AdminReport[]; more: boolean };

/** How much waits for the administrators (/api/admin/overview). */
export type AdminOverview = {
  reports: number;
  /** Support messages that nobody has opened yet. */
  messages: number;
  siteErrors: number;
};

export const adminReportListSize = 100;
export const decisionNoteLimit = 500;

/** Only a profile or a job post can be taken down; a person can be suspended. */
export function hasRemovableContent(kind: SubjectKind) {
  return kind === "crew" || kind === "job";
}

/** True while a measure is in force that can be taken back. */
export function canBeLifted(report: AdminReport) {
  return (
    !report.liftedAt &&
    (report.outcome === "account_suspended" ||
      (report.outcome === "content_removed" && report.kind === "crew"))
  );
}
