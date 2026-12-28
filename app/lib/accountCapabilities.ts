import type { MarketplaceAccountRole } from "./marketplaceCapabilities";

/** Whose account this is, for the menu and the dashboard. */
export type AccountPerson = {
  /** Empty when nobody has given a name yet. */
  name: string;
  email: string;
  /** A private address that works for an hour; empty without a photo. */
  photo: string;
  isAdmin: boolean;
};

/** What the account may do. The server checks it again every time. */
export type AccountCapabilities = {
  role: MarketplaceAccountRole;
  position: string;
  /** The own Crew ID, so that pages know the own profile. */
  crewId: string;
  canManageYachts: boolean;
  canPostJobs: boolean;
  canApplyToJobs: boolean;
  canUseCrewWorkspace: boolean;
  /** Height, weight, marital status and similar details in Find Crew. */
  canSeeCrewPersonalDetails: boolean;
  /** True while BlueDeck has taken the own profile out of Find Crew. */
  profileHidden: boolean;
  /** True once this member blocked somebody. Being blocked is not told. */
  blocksPeople: boolean;
};
