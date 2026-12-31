"use client";

import { Check, Copy, FileText, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { crewFacts } from "../../components/crewFacts";
import { useLanguage } from "../../components/LanguageProvider";
import { OwnPhoto, type OwnPhotoHandle } from "../../components/OwnPhoto";
import { PersonHead } from "../../components/PersonHead";
import { areas } from "../../components/site/areas";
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
import type { CrewProfile } from "../../lib/crewProfile";
import { failureText } from "../../lib/failureText";
import { useOwnProfile } from "../../lib/ownProfile";
import { positionLabel } from "../../lib/yachtLabels";
import { AboutDialog } from "./AboutDialog";
import { BasicsDialog } from "./BasicsDialog";
import { CertificateDialog } from "./CertificateDialog";
import { ExperienceDialog } from "./ExperienceDialog";
import { LanguagesDialog } from "./LanguagesDialog";
import { PersonalDialog } from "./PersonalDialog";
import { ProfileCards, type ProfileWindow } from "./ProfileCards";
import { CompletionCard, PhotosCard } from "./ProfileSide";
import { SkillsDialog } from "./SkillsDialog";

const copy = {
  en: {
    title: "My profile",
    openCv: "Open CV",
    copyId: (crewId: string) => `Copy your Crew ID ${crewId}`,
    copied: "Copied",
    otherTitle: "Profiles are for crew and captains",
    otherText: "With your account you run yachts.",
    dashboard: "Dashboard",
  },
  tr: {
    title: "Profilim",
    openCv: "CV’yi aç",
    copyId: (crewId: string) => `Crew ID’nizi kopyalayın: ${crewId}`,
    copied: "Kopyalandı",
    otherTitle: "Profil, mürettebat ve kaptanlar içindir",
    otherText: "Bu hesapla yat yönetirsiniz.",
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
          message={error ? failureText(error, language) : undefined}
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
  account: { userId, person },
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
  const open = readOnly ? undefined : setShown;
  const close = () => setShown(null);

  return (
    <Page>
      <Columns
        sideFirst
        head={
          <PersonHead
            photo={
              <OwnPhoto ref={photoRef} userId={userId} person={person} onCv />
            }
            name={profile.name || person.email}
            detail={positionLabel(profile.position, language)}
            facts={crewFacts(profile, language)}
            actions={
              <>
                <ButtonLink
                  tone="primary"
                  icon={FileText}
                  href={areas.cv.href}
                  transitionTypes={deeper}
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
            <CompletionCard
              profile={profile}
              onOpen={open}
              onPhoto={() => photoRef.current?.open()}
            />
            <PhotosCard />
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
      ) : null}
    </Page>
  );
}
