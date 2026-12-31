/** The four kinds of accounts, as they are kept. */
export const accountRoles = ["crew", "captain", "owner", "management"] as const;

export type AccountRole = (typeof accountRoles)[number];

/** They add yachts and run them. */
const yachtRoles: readonly AccountRole[] = ["captain", "owner", "management"];

/** They work on board, and have a profile with a CV. */
const crewRoles: readonly AccountRole[] = ["crew", "captain"];

export function isAccountRole(value: unknown): value is AccountRole {
  return accountRoles.includes(value as AccountRole);
}

export function canManageYachts(role: AccountRole) {
  return yachtRoles.includes(role);
}

export function worksOnBoard(role: AccountRole) {
  return crewRoles.includes(role);
}
