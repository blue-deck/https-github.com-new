"use client";

import {
  AlignLeft,
  BriefcaseBusiness,
  Camera,
  Contact,
  Eye,
  Languages,
  Search,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { crewAvailabilityLabel } from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { areas } from "../../components/site/areas";
import { Card, CardBody, CardHint, Row, Rows } from "../../components/ui/Card";
import { Field } from "../../components/ui/Form";
import { Progress } from "../../components/ui/State";
import {
  crewAvailabilityStatuses,
  type CrewAvailabilityStatus,
} from "../../lib/crewDiscovery";
import type { CrewExperience, CrewProfile } from "../../lib/crewProfile";
import type { ProfilePart } from "../../lib/crewProfileCompletion";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApiMessage } from "../../lib/memberApi";
import { changeOwnProfile } from "../../lib/ownProfile";
import type { ProfileWindow } from "./ProfileCards";

const copy = {
  en: {
    percent: (percent: number) => `Your profile is ${percent}% complete`,
    complete: "Your profile is complete",
    completeText: "Find Crew shows it as a complete profile.",
    steps: {
      photo: "Add your photo",
      basics: "Complete your basics",
      personal: "Complete your personal details",
      about: "Tell something about yourself",
      experience: "Add your experience",
      languages: "Add your languages",
      skills: "Choose your skills and strengths",
      wishes: "Say what job you are looking for",
    },
    moreAbout: "Tell a little more about yourself",
    moreDetails: (name: string) => `Tell more about ${name}`,
    anotherExperience: "Add another experience",
    availability: "Availability",
    start: "When can you start?",
    listed: "You are shown in Find Crew.",
    unlisted:
      "You are not shown in Find Crew. Employers you apply to still see your profile.",
    saved: "Your availability was saved.",
    ownListing: "How others see my profile",
  },
  tr: {
    percent: (percent: number) => `Profiliniz %${percent} dolu`,
    complete: "Profiliniz eksiksiz",
    completeText: "Mürettebat Bul’da “Eksiksiz profil” olarak görünür.",
    steps: {
      photo: "Fotoğrafınızı ekleyin",
      basics: "Temel bilgilerinizi tamamlayın",
      personal: "Kişisel bilgilerinizi tamamlayın",
      about: "Kendinizi tanıtın",
      experience: "Deneyiminizi ekleyin",
      languages: "Konuştuğunuz dilleri ekleyin",
      skills: "Becerilerinizi ve güçlü yönlerinizi seçin",
      wishes: "Nasıl bir iş aradığınızı belirtin",
    },
    moreAbout: "Kendinizi biraz daha anlatın",
    moreDetails: (name: string) => `${name} deneyiminizi biraz daha anlatın`,
    anotherExperience: "Bir deneyim daha ekleyin",
    availability: "Müsaitlik",
    start: "Ne zaman başlayabilirsiniz?",
    listed: "Mürettebat Bul’da görünüyorsunuz.",
    unlisted:
      "Mürettebat Bul’da görünmüyorsunuz. Başvurduğunuz işverenler profilinizi yine görür.",
    saved: "Müsaitliğiniz kaydedildi.",
    ownListing: "Başkaları profilimi nasıl görüyor?",
  },
} as const;

const stepIcons: Record<ProfilePart, LucideIcon> = {
  photo: Camera,
  basics: Contact,
  personal: UserRound,
  about: AlignLeft,
  experience: BriefcaseBusiness,
  languages: Languages,
  skills: Sparkles,
  wishes: Search,
};
const mostSteps = 3;

/** How much of a profile is there, and what would help the most. */
export function CompletionCard({
  profile,
  onOpen,
  onPhoto,
}: {
  profile: CrewProfile;
  onOpen: ((window: ProfileWindow) => void) | undefined;
  onPhoto: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { complete, missing, percent } = profile.completion;
  if (complete) {
    return (
      <Card title={c.complete}>
        <CardBody>
          <CardHint>{c.completeText}</CardHint>
        </CardBody>
      </Card>
    );
  }

  const brief = profile.experiences.find(isBrief);
  function step(part: ProfilePart) {
    if (part === "experience") {
      return {
        title: brief
          ? c.moreDetails(brief.name)
          : profile.experiences.length
            ? c.anotherExperience
            : c.steps.experience,
        open: () => onOpen?.({ part, experience: brief || null }),
      };
    }
    return {
      title: part === "about" && profile.about ? c.moreAbout : c.steps[part],
      open: () => (part === "photo" ? onPhoto() : onOpen?.({ part })),
    };
  }

  return (
    <Card title={c.percent(percent)}>
      <CardBody>
        <Progress done={percent} total={100} label={c.percent(percent)} />
      </CardBody>
      {onOpen ? (
        <Rows>
          {missing.slice(0, mostSteps).map((part) => {
            const { title, open } = step(part);
            return (
              <Row
                key={part}
                icon={stepIcons[part]}
                title={title}
                onClick={open}
              />
            );
          })}
        </Rows>
      ) : null}
    </Card>
  );
}

/** Little is said about this work: a detail or most of its story is missing. */
function isBrief(experience: CrewExperience) {
  const { elsewhere, yachtType, yachtProgram, yachtSize } = experience;
  return (
    experience.duties.length < 160 ||
    !experience.location ||
    (!elsewhere && !(yachtType && yachtProgram && yachtSize))
  );
}

/** From when somebody can work. It decides who finds them. */
export function AvailabilityCard({
  availability,
  hidden,
  readOnly,
}: {
  availability: CrewAvailabilityStatus;
  /** BlueDeck itself has taken the profile out of Find Crew. */
  hidden: boolean;
  readOnly: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [saving, setSaving] = useState<CrewAvailabilityStatus | null>(null);
  const listed = availability !== "Not available";

  async function save(chosen: CrewAvailabilityStatus) {
    setSaving(chosen);
    try {
      await changeOwnProfile({
        method: "PATCH",
        body: { availability: chosen },
      });
      notify.success(c.saved);
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card title={c.availability}>
      <CardBody>
        <Field
          label={c.start}
          hint={hidden ? undefined : listed ? c.listed : c.unlisted}
        >
          {(control) => (
            <select
              {...control}
              value={saving || availability}
              disabled={readOnly || saving !== null}
              onChange={(event) =>
                void save(event.target.value as CrewAvailabilityStatus)
              }
            >
              {crewAvailabilityStatuses.map((status) => (
                <option key={status} value={status}>
                  {crewAvailabilityLabel(status, language)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </CardBody>
    </Card>
  );
}

/** What else belongs to a profile and has a page of its own. */
export function OtherPages({
  crewId,
  listed,
}: {
  crewId: string;
  listed: boolean;
}) {
  const { language } = useLanguage();
  const { photos, team } = areas;
  return (
    <Card>
      <Rows>
        {listed ? (
          <Row
            icon={Eye}
            title={copy[language].ownListing}
            href={`/find-crew/${encodeURIComponent(crewId)}`}
          />
        ) : null}
        {[photos, team].map((area) => (
          <Row
            key={area.href}
            icon={area.icon}
            title={area[language]}
            href={area.href}
          />
        ))}
      </Rows>
    </Card>
  );
}
