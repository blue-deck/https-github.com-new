/** The crew of one yacht as the captain sees it. */

export type YachtCrewMember = {
  membershipId: string;
  crewProfileId: string;
  name: string;
  crewId: string;
  position: string;
  department: string;
  /** The day this stay began, YYYY-MM-DD. */
  since: string | null;
  email: string;
  phone: string;
  nationality: string;
  /** What runs out first comes first. */
  papers: CrewPaper[];
};

/** A paper from the crew member's CV and the day it runs out. */
export type CrewPaper = {
  name: string;
  expiryDate: string;
};

export type YachtInvitation = {
  id: string;
  status: "pending" | "expired" | "declined";
  /** The Crew ID or e-mail address the captain typed. */
  recipient: string;
  position: string;
  department: string;
  /** Only for an invitation that can still be accepted. */
  link: string | null;
  createdAt: string;
  expiresAt: string;
};

/** "paused" while an administrator lets this captain invite nobody. */
export type YachtInvitationAccess = "open" | "paused";

export type YachtCrewOverview = {
  yacht: { id: string; name: string };
  members: YachtCrewMember[];
  invitations: YachtInvitation[];
  invitationAccess: YachtInvitationAccess;
};
