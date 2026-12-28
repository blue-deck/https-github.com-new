"use client";

import { UserRound } from "lucide-react";
import type { AccountPerson } from "../lib/accountCapabilities";
import { steadyLink } from "../lib/steadyLinks";
import { initialsOf } from "./ui/Card";
import { Photo } from "./ui/Photo";

/** The member's own photo, or initials while there is none. */
export function PersonPhoto({ person }: { person: AccountPerson | null }) {
  if (!person) return <UserRound aria-hidden />;
  return (
    <Photo link={person.photo && steadyLink(person.photo)}>
      <span data-i18n-ignore>{initialsOf(person.name || person.email)}</span>
    </Photo>
  );
}
