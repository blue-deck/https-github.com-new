import type { YachtPlace, YachtWorkspaceCard } from "./yachtWorkspace";
import type { WorkOrder } from "./yachtWork";

/** An open checklist of this member, as short as a line. */
export type OwnChecklist = {
  id: string;
  title: string;
  dueDate: string | null;
  done: number;
  total: number;
  sentBack: boolean;
};

/** One yacht with everything somebody on board needs at a glance. */
export type YachtOverview = {
  yacht: YachtWorkspaceCard;
  place: YachtPlace;
  /** For the crew: whose yacht it is, and the own place on it. */
  boarding: {
    membershipId: string;
    captainName: string;
    position: string;
    department: string;
    since: string;
  } | null;
  /** What this member is to do here. */
  mine: { checklists: OwnChecklist[]; work: WorkOrder[] };
  summary: {
    /** Everybody on board, the captain included for the crew. */
    crew: number;
    openWork: number;
    urgentWork: number;
    lateWork: number;
    /** For the crew: only what the captain shows to them. */
    documents: number;
    /** What only the captain takes care of; nothing of it for the crew. */
    captain: {
      crewWithExpiredPapers: number;
      crewWithExpiringPapers: number;
      waitingInvitations: number;
      openChecklists: number;
      lateChecklists: number;
      finishedChecklists: number;
      expiredDocuments: number;
      expiringDocuments: number;
    } | null;
  };
};
