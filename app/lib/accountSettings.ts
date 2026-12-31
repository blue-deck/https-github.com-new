import {
  canManageYachts,
  worksOnBoard,
  type AccountRole,
} from "./accountRoles";

/** Work that belongs to one type of account and cannot move to another. */
export type AccountTies = {
  yachts: number;
  yachtsOnBoard: number;
};

export type AccountSettings = {
  name: string;
  email: string;
  /** A new address whose links have not been opened yet. */
  newEmail: string | null;
  role: AccountRole;
  position: string;
  ties: AccountTies;
};

/** How long the links to confirm a new address work. */
export const emailChangeMinutes = 60;

/**
 * What has to be finished before this change. The database decides the same
 * way; the page only wants to say it before somebody tries.
 */
export function accountTypeObstacles(
  from: AccountRole,
  to: AccountRole,
  ties: AccountTies,
): Array<keyof AccountTies> {
  const leftBehind: Array<keyof AccountTies> = [];
  if (canManageYachts(from) && !canManageYachts(to)) leftBehind.push("yachts");
  if (worksOnBoard(from) && !worksOnBoard(to)) leftBehind.push("yachtsOnBoard");
  return leftBehind.filter((tie) => ties[tie] > 0);
}
