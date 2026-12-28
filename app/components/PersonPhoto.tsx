"use client";

import { UserRound } from "lucide-react";
import { useState } from "react";
import type { AccountPerson } from "../lib/accountCapabilities";
import { steadyLink } from "../lib/steadyLinks";
import { initialsOf } from "./ui/Card";

/** The member's own photo, or initials while there is none. */
export function PersonPhoto({ person }: { person: AccountPerson | null }) {
  const [lost, setLost] = useState("");
  if (!person) return <UserRound aria-hidden />;
  const photo = person.photo && steadyLink(person.photo);
  if (!photo || photo === lost) {
    return (
      <span data-i18n-ignore>{initialsOf(person.name || person.email)}</span>
    );
  }
  return (
    <img
      src={photo}
      alt=""
      decoding="async"
      referrerPolicy="no-referrer"
      // The access to it has ended, or there is no connection.
      onError={() => setLost(photo)}
    />
  );
}
