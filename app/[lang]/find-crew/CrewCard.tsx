"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import {
  crewAvailabilityLabel,
  crewProfileTexts,
} from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { SaveButton } from "../../components/SaveButton";
import styles from "../../components/search/ListingCard.module.css";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import { Photo } from "../../components/ui/Photo";
import { formatCrewExperienceDuration } from "../../lib/crewExperience";
import type { DiscoverableCrewPreview } from "../../lib/findCrewData";
import { positionLabel } from "../../lib/yachtLabels";
import { nationalityLabel } from "./crewSearchTerms";

const copy = {
  en: {
    nameHidden: "The full name is hidden",
    onYachts: (years: string) => `${years} on yachts`,
    elsewhere: (years: string) => `${years} in other work`,
  },
  tr: {
    nameHidden: "Tam adı gizli",
    onYachts: (years: string) => `Yatta ${years}`,
    elsewhere: (years: string) => `Yat dışında ${years}`,
  },
};

/** One person in Find Crew. The name stays short until somebody may see it. */
export function CrewCard({ profile }: { profile: DiscoverableCrewPreview }) {
  const { language } = useLanguage();
  const c = copy[language];
  const texts = crewProfileTexts[language];
  const page = `/find-crew/${encodeURIComponent(profile.crewId)}`;
  const experience = (years: number, words: (years: string) => string) =>
    years > 0 ? words(formatCrewExperienceDuration(years, language)) : "";
  const { availabilityStatus: available } = profile;
  const facts = [
    available && {
      label: crewAvailabilityLabel(available, language),
      tone: available === "Available" ? "success" : "warning",
    },
    {
      label:
        profile.nationality && nationalityLabel(profile.nationality, language),
    },
    { label: experience(profile.yachtExperienceYears, c.onYachts) },
    { label: experience(profile.otherExperienceYears, c.elsewhere) },
    { label: profile.premiumProfile ? texts.completeProfile : "" },
  ];
  return (
    <article className={styles.card} data-i18n-ignore>
      <div className={styles.head}>
        <span className={styles.photo} aria-hidden>
          <Photo link={profile.profilePhotoUrl} lazy>
            {profile.initials}
          </Photo>
        </span>
        <div className={styles.name}>
          <h3 className={styles.title}>
            <Link href={page} transitionTypes={deeper}>
              {positionLabel(profile.currentPosition, language) ||
                texts.anyPosition}
              <LinkHint />
            </Link>
          </h3>
          <p className={styles.detail}>
            {profile.displayName}
            <LockKeyhole role="img" aria-label={c.nameHidden} />
          </p>
        </div>
        <div className={styles.action}>
          <SaveButton kind="crew" id={profile.crewId} page={page} look="icon" />
        </div>
      </div>
      <ul className={styles.facts}>
        {facts.map((fact) =>
          fact && fact.label ? (
            <li key={fact.label} data-tone={"tone" in fact ? fact.tone : null}>
              {fact.label}
            </li>
          ) : null,
        )}
      </ul>
    </article>
  );
}
