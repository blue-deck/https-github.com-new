import type { MarketplaceAccountRole } from "./marketplaceCapabilities";

/** Work that belongs to one type of account and cannot move to another. */
export type AccountTies = {
  yachts: number;
  openJobPosts: number;
  yachtsOnBoard: number;
  openApplications: number;
  teamLinks: number;
};

export type AccountSettings = {
  name: string;
  email: string;
  /** A new address whose links have not been opened yet. */
  newEmail: string | null;
  role: MarketplaceAccountRole;
  position: string;
  ties: AccountTies;
};

/** How long the links to confirm a new address work. */
export const emailChangeMinutes = 60;

const runsYachts: readonly MarketplaceAccountRole[] = [
  "captain",
  "owner",
  "management",
];
const worksOnBoard: readonly MarketplaceAccountRole[] = ["crew", "captain"];

/**
 * What has to be finished before this change. The database decides the same
 * way; the page only wants to say it before somebody tries.
 */
export function accountTypeObstacles(
  from: MarketplaceAccountRole,
  to: MarketplaceAccountRole,
  ties: AccountTies,
): Array<keyof AccountTies> {
  const leftBehind: Array<keyof AccountTies> = [];
  if (runsYachts.includes(from) && !runsYachts.includes(to)) {
    leftBehind.push("yachts", "openJobPosts");
  }
  if (worksOnBoard.includes(from) && !worksOnBoard.includes(to)) {
    leftBehind.push("yachtsOnBoard", "openApplications", "teamLinks");
  }
  return leftBehind.filter((tie) => ties[tie] > 0);
}
