"use client";

import { LockKeyhole } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { CrewPersonalDetails } from "../lib/crewPersonalDetails";
import { translatePhrase } from "../lib/i18n";
import type { EmployerJobApplicationDetails } from "../lib/jobApplications";
import { positionLabel } from "../lib/yachtLabels";
import { crewFacts, type DescribedCrew } from "./crewFacts";
import { crewProfileTexts, nationalityLabel } from "./crewProfileTexts";
import { useLanguage } from "./LanguageProvider";
import { ListingHead } from "./search/ListingHead";
import { Card, CardBody, Facts, Tags } from "./ui/Card";
import { Columns } from "./ui/Page";
import { Photo } from "./ui/Photo";
import { PhotoGrid, PhotoViewer } from "./ui/Photos";

type CrewProfile = DescribedCrew &
  Pick<
    EmployerJobApplicationDetails["candidate"],
    | "displayName"
    | "initials"
    | "profilePhotoUrl"
    | "currentPosition"
    | "professionalSummary"
    | "galleryPhotos"
    | "location"
    | "skills"
    | "characteristics"
    | "seekingPositions"
    | "workPreferences"
    | "employmentTypes"
    | "preferredLocations"
    | "languages"
  > & { hasTeamCouple?: boolean };

/**
 * One person, in Find Crew and in an application: who they are, what they
 * wrote about themselves, and beside it what the reader can do.
 */
export function CrewProfileView({
  profile,
  personal,
  personalNote,
  nameHidden = false,
  side,
  sideStays,
}: {
  profile: CrewProfile;
  /** Left out when the reader may not see these details. */
  personal?: CrewPersonalDetails | null;
  personalNote?: ReactNode;
  /** The name is only a hint; the position then stands above it. */
  nameHidden?: boolean;
  side: ReactNode;
  sideStays?: boolean;
}) {
  const { language } = useLanguage();
  const c = crewProfileTexts[language];
  const [enlarged, setEnlarged] = useState(false);
  const own = (value: string) => translatePhrase(value, language);
  const { profilePhotoUrl: portrait, galleryPhotos: photos } = profile;
  const position =
    positionLabel(profile.currentPosition, language) || c.anyPosition;

  const details = [
    {
      label: c.nationality,
      value: nationalityLabel(profile.nationality, language),
    },
    { label: c.location, value: profile.location },
    ...(personal
      ? [
          { label: c.gender, value: own(personal.gender) },
          { label: c.maritalStatus, value: own(personal.maritalStatus) },
          {
            label: c.height,
            value: personal.heightCm && `${personal.heightCm} cm`,
          },
          {
            label: c.weight,
            value: personal.weightKg && `${personal.weightKg} kg`,
          },
          { label: c.smoker, value: own(personal.smoker) },
          { label: c.visibleTattoos, value: own(personal.visibleTattoos) },
        ]
      : []),
    {
      label: c.teamCouple,
      value: profile.hasTeamCouple && c.teamCoupleConnected,
    },
  ].filter((detail) => detail.value);
  const groups = [
    { label: c.skills, items: profile.skills },
    { label: c.characteristics, items: profile.characteristics },
    { label: c.seekingPositions, items: profile.seekingPositions },
    { label: c.employmentTypes, items: profile.employmentTypes },
    { label: c.workPreferences, items: profile.workPreferences },
    { label: c.preferredLocations, items: profile.preferredLocations },
  ]
    .filter((group) => group.items.length)
    .map(({ label, items }) => ({ label, items: items.map(own) }));

  return (
    <>
      <Columns
        sideFirst
        sideStays={sideStays}
        side={side}
        head={
          <ListingHead
            photo={
              portrait ? (
                <button
                  type="button"
                  aria-label={c.enlarge}
                  aria-haspopup="dialog"
                  onClick={() => setEnlarged(true)}
                >
                  <Photo link={portrait}>{profile.initials}</Photo>
                </button>
              ) : (
                <span aria-hidden>{profile.initials}</span>
              )
            }
            title={nameHidden ? position : profile.displayName}
            detail={
              nameHidden ? (
                <>
                  {profile.displayName}
                  <LockKeyhole role="img" aria-label={c.nameHidden} />
                </>
              ) : (
                position
              )
            }
            facts={crewFacts(profile, language)}
          />
        }
      >
        {profile.professionalSummary ? (
          <Card title={c.summary}>
            <CardBody>
              <p
                style={{
                  overflowWrap: "anywhere",
                  lineHeight: 1.75,
                  whiteSpace: "pre-line",
                }}
              >
                {profile.professionalSummary}
              </p>
            </CardBody>
          </Card>
        ) : null}
        {photos.length ? (
          <Card title={c.photos}>
            <CardBody>
              <PhotoGrid links={photos} />
            </CardBody>
          </Card>
        ) : null}
        {details.length || personalNote ? (
          <Card title={c.personalDetails}>
            <CardBody>
              <Facts items={details} />
              {personalNote}
            </CardBody>
          </Card>
        ) : null}
        {profile.languages.length ? (
          <Card title={c.languages}>
            <CardBody>
              <Facts
                items={profile.languages.map((item) => ({
                  label: own(item.name),
                  value: own(item.level) || "✓",
                }))}
              />
            </CardBody>
          </Card>
        ) : null}
        {groups.length ? (
          <Card title={c.skillsAndWishes}>
            <CardBody>
              <Tags groups={groups} />
            </CardBody>
          </Card>
        ) : null}
      </Columns>
      {enlarged ? (
        <PhotoViewer
          photos={[portrait, ...photos].map((link) => ({ link }))}
          onClose={() => setEnlarged(false)}
        />
      ) : null}
    </>
  );
}
