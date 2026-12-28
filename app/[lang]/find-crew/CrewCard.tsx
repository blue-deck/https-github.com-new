"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { crewFacts } from "../../components/crewFacts";
import { crewProfileTexts } from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { SaveButton } from "../../components/SaveButton";
import styles from "../../components/search/ListingCard.module.css";
import { ShortFacts } from "../../components/search/ListingHead";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import { Photo } from "../../components/ui/Photo";
import type { DiscoverableCrewPreview } from "../../lib/findCrewData";
import { positionLabel } from "../../lib/yachtLabels";

/** One person in Find Crew. The name stays short until somebody may see it. */
export function CrewCard({ profile }: { profile: DiscoverableCrewPreview }) {
  const { language } = useLanguage();
  const texts = crewProfileTexts[language];
  const page = `/find-crew/${encodeURIComponent(profile.crewId)}`;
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
            <LockKeyhole role="img" aria-label={texts.nameHidden} />
          </p>
        </div>
        <div className={styles.action}>
          <SaveButton kind="crew" id={profile.crewId} page={page} look="icon" />
        </div>
      </div>
      <ShortFacts facts={crewFacts(profile, language)} />
    </article>
  );
}
