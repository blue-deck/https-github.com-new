"use client";

import { crewProfileAddress, type CrewProfile } from "./crewProfile";
import {
  changeMemberData,
  memberApi,
  refreshMemberData,
  useMemberData,
} from "./memberApi";

type OwnProfile = { profile: CrewProfile };

/** The crew profile of the member who is using this window. */
export function useOwnProfile() {
  return useMemberData<OwnProfile>(crewProfileAddress);
}

/**
 * Changes something about the own profile and shows it at once. `part` is the
 * address below the profile: an experience or a paper.
 */
export async function changeOwnProfile(
  request: { method: "PATCH" | "PUT" | "DELETE"; body?: unknown },
  part = "",
) {
  const { profile } = await memberApi<{ profile: CrewProfile | null }>(
    `${crewProfileAddress}${part}`,
    request,
  );
  if (profile) {
    changeMemberData<OwnProfile>(crewProfileAddress, () => ({ profile }));
  } else {
    // It is saved, only its new state could not be read.
    refreshMemberData(crewProfileAddress);
  }
  // The menu and the dashboard tell of it as well.
  refreshMemberData("/api/account/");
}
