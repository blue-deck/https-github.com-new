import type { ChecklistRecord } from "./checklists";
import type { StandingService } from "./yachtCare";
import type { WorkOrder } from "./yachtWork";

/** What waits for a member who works on board, on any yacht. */

export type CrewInvitation = {
  token: string;
  yachtName: string;
  captainName: string;
  position: string;
  department: string;
  expiresAt: string;
};

export type CrewYacht = {
  yachtId: string;
  name: string;
  photoUrl: string | null;
  captainName: string;
  position: string;
  department: string;
  /** The day this stay began, YYYY-MM-DD. */
  since: string | null;
  sharedDocuments: number;
};

export type CrewPastYacht = {
  yachtId: string;
  name: string;
  position: string;
  since: string | null;
  until: string | null;
};

/** The yachts somebody works on, and those that would like to have them. */
export type CrewBoardings = {
  /** Null until the member has a crew profile. */
  crewId: string | null;
  name: string;
  invitations: CrewInvitation[];
  yachts: CrewYacht[];
  pastYachts: CrewPastYacht[];
};

export type OwnWork = WorkOrder & { yachtId: string; yachtName: string };

export type CrewWorkspace = CrewBoardings & {
  /** What is still to be done. */
  checklists: ChecklistRecord[];
  /** How many are finished; they are loaded when somebody looks at them. */
  finishedChecklists: number;
  /** Open defects and work, also on the own yachts of a captain. */
  work: OwnWork[];
  /** Maintenance that has come close. */
  services: Array<StandingService & { yachtName: string }>;
};
