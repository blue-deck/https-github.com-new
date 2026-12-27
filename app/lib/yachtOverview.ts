import type { YachtWorkspaceCard } from "./yachtWorkspace";

/** One yacht with the numbers its captain needs at a glance. */
export type YachtOverview = {
  yacht: YachtWorkspaceCard;
  summary: {
    crew: number;
    crewWithExpiredPapers: number;
    crewWithExpiringPapers: number;
    waitingInvitations: number;
    openChecklists: number;
    lateChecklists: number;
    finishedChecklists: number;
    documents: number;
    expiredDocuments: number;
    expiringDocuments: number;
  };
};
