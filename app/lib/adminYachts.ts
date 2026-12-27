/** A yacht as an administrator sees it. */
export type AdminYacht = {
  id: string;
  name: string;
  model: string;
  captainName: string;
  captainEmail: string;
  crewCount: number;
  createdAt: string;
  /** Set while the captain of this yacht cannot invite anybody. */
  paused: { reason: string; since: string } | null;
};

export type AdminYachtList = {
  yachts: AdminYacht[];
  /** True when there are more yachts than one answer shows. */
  more: boolean;
};

export const adminYachtListSize = 100;
export const pauseReasonLimit = 240;
