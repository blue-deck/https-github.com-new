"use client";

import { Check, Copy, FileText, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { crewFacts } from "../../components/crewFacts";
import { experienceYears } from "../../components/crewExperienceTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { OwnPhoto, type OwnPhotoHandle } from "../../components/OwnPhoto";
import { ProfileHiddenNote } from "../../components/ProfileHiddenNote";
import { ListingHead } from "../../components/search/ListingHead";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Columns, Page } from "../../components/ui/Page";
import { deeper } from "../../components/ui/PageMotion";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import { useCopy } from "../../components/ui/useCopy";
import {
  refreshAccountAccess,
  useAccountAccess,
  type AccountAccess,
} from "../../lib/accountAccess";
import { crewCvPath, noteCvOpenedHere } from "../../lib/crewCvClient";
import type { CrewProfile } from "../../lib/crewProfile";
import { translatePhrase } from "../../lib/i18n";
import { memberApiMessage } from "../../lib/memberApi";
import { useOwnProfile } from "../../lib/ownProfile";
import { positionLabel } from "../../lib/yachtLabels";
import { AboutDialog } from "./AboutDialog";
import { BasicsDialog } from "./BasicsDialog";
import { CertificateDialog } from "./CertificateDialog";
import { ExperienceDialog } from "./ExperienceDialog";
import { LanguagesDialog } from "./LanguagesDialog";
import { PersonalDialog } from "./PersonalDialog";
import { ProfileCards, type ProfileWindow } from "./ProfileCards";
import { AvailabilityCard, CompletionCard, OtherPages } from "./ProfileSide";
import { SkillsDialog } from "./SkillsDialog";
import { WishesDialog } from "./WishesDialog";

const copy = {
  en: {
    title: "My profile",
    openCv: "Open CV",
    copyId: (crewId: string) => `Copy your Crew ID ${crewId}`,
    copied: "Copied",
    otherTitle: "Profiles are for crew and captains",
    otherText: "With your account you run yachts and post jobs.",
    dashboard: "Dashboard",
  },
  tr: {
    title: "Profilim",
    openCv: "CV’yi aç",
    copyId: (crewId: string) => `Crew ID’nizi kopyalayın: ${crewId}`,
    copied: "Kopyalandı",
    otherTitle: "Profil, mürettebat ve kaptanlar içindir",
    otherText: "Bu hesapla yat yönetir, ilan verirsiniz.",
    dashboard: "Panel",
  },
} as const;

/** Everything a crew member tells about themselves. */
export function ProfilePage() {
  const { language } = useLanguage();
  const c = copy[language];
  const account = useAccountAccess();
  const { data, error, old, reload } = useOwnProfile();

  if (data && account.status === "ready") {
    // An older state from this device can be read, but not changed.
    return <Profile account={account} profile={data.profile} readOnly={old} />;
  }
  const lost = error || account.status === "unavailable";
  return (
    <Page busy={!lost}>
      <h1 className="sr-only">{c.title}</h1>
      {error?.code === "crew_only" ? (
        <EmptyState
          icon={UserRound}
          title={c.otherTitle}
          action={
            <ButtonLink href="/dashboard" tone="primary">
              {c.dashboard}
            </ButtonLink>
          }
        >
          {c.otherText}
        </EmptyState>
      ) : lost ? (
        <ErrorState
          message={
            error
              ? translatePhrase(memberApiMessage(error), language)
              : undefined
          }
          onRetry={() => {
            refreshAccountAccess();
            void reload();
          }}
        />
      ) : (
        <Loading rows={7} />
      )}
    </Page>
  );
}

function Profile({
  account: { userId, person, capabilities },
  profile,
  readOnly,
}: {
  account: Extract<AccountAccess, { status: "ready" }>;
  profile: CrewProfile;
  readOnly: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, copy: copyText } = useCopy();
  const photoRef = useRef<OwnPhotoHandle>(null);
  const [shown, setShown] = useState<ProfileWindow | null>(null);
  const { crewId } = profile;
  const { yachtYears, otherYears } = experienceYears(profile.experiences);
  const open = readOnly ? undefined : setShown;
  const close = () => setShown(null);

  return (
    <Page>
      <Columns
        sideFirst
        head={
          <ListingHead
            photo={
              <OwnPhoto
                ref={photoRef}
                userId={userId}
                person={person}
                onProfile
              />
            }
            title={profile.name || person.email}
            detail={positionLabel(profile.position, language)}
            facts={crewFacts(
              {
                availabilityStatus: profile.availability,
                nationality: profile.nationality,
                experienceYears: yachtYears,
                otherExperienceYears: otherYears,
                referenceCount: profile.experiences.flatMap(
                  ({ references }) => references,
                ).length,
                premiumProfile: profile.completion.complete,
              },
              language,
            )}
            actions={
              <>
                <ButtonLink
                  tone="primary"
                  icon={FileText}
                  href={crewCvPath(crewId)}
                  transitionTypes={deeper}
                  onClick={() => noteCvOpenedHere(crewId)}
                >
                  {c.openCv}
                </ButtonLink>
                <Button
                  icon={copied ? Check : Copy}
                  aria-label={copied ? c.copied : c.copyId(crewId)}
                  onClick={() => void copyText(crewId)}
                >
                  {copied ? c.copied : `Crew ID ${crewId}`}
                </Button>
              </>
            }
          />
        }
        side={
          <>
            {capabilities.profileHidden ? <ProfileHiddenNote /> : null}
            <CompletionCard
              profile={profile}
              onOpen={open}
              onPhoto={() => photoRef.current?.open()}
            />
            <AvailabilityCard
              availability={profile.availability}
              hidden={capabilities.profileHidden}
              readOnly={readOnly}
            />
            <OtherPages
              crewId={crewId}
              listed={
                !capabilities.profileHidden &&
                profile.availability !== "Not available"
              }
            />
          </>
        }
      >
        <ProfileCards profile={profile} onOpen={open} />
      </Columns>
      {shown?.part === "basics" ? (
        <BasicsDialog profile={profile} onClose={close} />
      ) : shown?.part === "personal" ? (
        <PersonalDialog profile={profile} onClose={close} />
      ) : shown?.part === "about" ? (
        <AboutDialog profile={profile} onClose={close} />
      ) : shown?.part === "experience" ? (
        <ExperienceDialog experience={shown.experience} onClose={close} />
      ) : shown?.part === "certificate" ? (
        <CertificateDialog
          profileId={profile.id}
          certificate={shown.certificate}
          onClose={close}
        />
      ) : shown?.part === "languages" ? (
        <LanguagesDialog profile={profile} onClose={close} />
      ) : shown?.part === "skills" ? (
        <SkillsDialog profile={profile} onClose={close} />
      ) : shown?.part === "wishes" ? (
        <WishesDialog profile={profile} onClose={close} />
      ) : null}
    </Page>
  );
}
