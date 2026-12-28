"use client";

import { useMemo } from "react";
import type { AccountCapabilities, AccountPerson } from "./accountCapabilities";
import { refreshMemberData, useMemberData } from "./memberApi";
import { useSignedInUser } from "./signedInUser";

export const accountAddress = "/api/account/capabilities";

/**
 * Who is using this window and what their account may do. One answer is shared
 * by every component and survives moving between pages, so nothing flashes for
 * what is already known. The server repeats every permission check; this only
 * decides what to show.
 */
export type AccountAccess =
  | {
      status: "checking" | "signed-out" | "unavailable";
      userId: "";
      person: null;
      capabilities: null;
    }
  | {
      status: "ready";
      userId: string;
      person: AccountPerson;
      capabilities: AccountCapabilities;
    };

export function useAccountAccess(): AccountAccess {
  const userId = useSignedInUser();
  const { data, error } = useMemberData<AccountPerson & AccountCapabilities>(
    userId ? accountAddress : null,
    { freshSeconds: 300 },
  );
  return useMemo(() => {
    if (userId && data) {
      return { status: "ready", userId, person: data, capabilities: data };
    }
    return {
      status: userId === "" ? "signed-out" : error ? "unavailable" : "checking",
      userId: "",
      person: null,
      capabilities: null,
    };
  }, [userId, data, error]);
}

/** After a change of the own account: asks the server again. */
export function refreshAccountAccess() {
  refreshMemberData(accountAddress);
}
