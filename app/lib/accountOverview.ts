import type { CrewInvitation } from "./crewWorkspace";

export const overviewAddress = "/api/account/overview";

/**
 * What there is in the areas of an account, and what waits for an answer.
 * A part is null for an account without that area, and when it could not be
 * read.
 */
export type AccountOverview = {
  /** Yachts that would like to have this member on board. */
  invitations: CrewInvitation[] | null;
  /** The yachts somebody works on, and how many checklists are open there. */
  deck: {
    yachts: Array<{ name: string; position: string }>;
    toDo: number;
  } | null;
  profile: {
    /** From 0 to 100. */
    completion: number;
    complete: boolean;
  } | null;
  /** The names of the own yachts, the newest first. */
  yachts: string[] | null;
};
