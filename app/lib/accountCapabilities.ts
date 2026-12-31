import type { AccountRole } from "./accountRoles";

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
  role: AccountRole;
  position: string;
  /** The own Crew ID; with it a captain invites somebody to a yacht. */
  crewId: string;
  canManageYachts: boolean;
  worksOnBoard: boolean;
  /** True once this member blocked somebody. Being blocked is not told. */
  blocksPeople: boolean;
};
