"use client";

import { useLanguage } from "./LanguageProvider";
import { ButtonLink } from "./ui/Button";
import { Note } from "./ui/State";

const copy = {
  en: {
    title: "Your profile is not shown at the moment",
    text: "BlueDeck took it out of Find Crew after checking a report. Write to us if you think this is a mistake.",
    support: "Contact support",
  },
  tr: {
    title: "Profiliniz şu anda gösterilmiyor",
    text: "BlueDeck bir şikâyeti inceledikten sonra profilinizi Mürettebat Bul’dan kaldırdı. Bir yanlışlık olduğunu düşünüyorsanız bize yazın.",
    support: "Desteğe yazın",
  },
} as const;

/** For a member whose profile was taken out of Find Crew. */
export function ProfileHiddenNote() {
  const c = copy[useLanguage().language];
  return (
    <Note
      tone="warning"
      title={c.title}
      actions={
        <ButtonLink href="/support" size="small">
          {c.support}
        </ButtonLink>
      }
    >
      {c.text}
    </Note>
  );
}
