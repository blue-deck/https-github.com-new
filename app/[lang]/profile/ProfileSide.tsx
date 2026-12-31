"use client";

import {
  AlignLeft,
  BriefcaseBusiness,
  Camera,
  Contact,
  Languages,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { areas } from "../../components/site/areas";
import { Card, CardBody, CardHint, Row, Rows } from "../../components/ui/Card";
import { Progress } from "../../components/ui/State";
import type { CrewExperience, CrewProfile } from "../../lib/crewProfile";
import type { ProfilePart } from "../../lib/crewProfileCompletion";
import type { ProfileWindow } from "./ProfileCards";

const copy = {
  en: {
    percent: (percent: number) => `Your CV is ${percent}% complete`,
    complete: "Your CV is complete",
    completeText: "Open it to save it as a PDF or to hand it on.",
    steps: {
      photo: "Add your photo",
      basics: "Complete your basics",
      personal: "Complete your personal details",
      about: "Tell something about yourself",
      experience: "Add your experience",
      languages: "Add your languages",
      skills: "Choose your skills and strengths",
    },
    moreAbout: "Tell a little more about yourself",
    moreDetails: (name: string) => `Tell more about ${name}`,
    anotherExperience: "Add another experience",
    photosDetail: "Up to four of them stand on your CV",
  },
  tr: {
    percent: (percent: number) => `CV’niz %${percent} dolu`,
    complete: "CV’niz eksiksiz",
    completeText: "Açıp PDF olarak kaydedebilir veya paylaşabilirsiniz.",
    steps: {
      photo: "Fotoğrafınızı ekleyin",
      basics: "Temel bilgilerinizi tamamlayın",
      personal: "Kişisel bilgilerinizi tamamlayın",
      about: "Kendinizi tanıtın",
      experience: "Deneyiminizi ekleyin",
      languages: "Konuştuğunuz dilleri ekleyin",
      skills: "Becerilerinizi ve güçlü yönlerinizi seçin",
    },
    moreAbout: "Kendinizi biraz daha anlatın",
    moreDetails: (name: string) => `${name} deneyiminizi biraz daha anlatın`,
    anotherExperience: "Bir deneyim daha ekleyin",
    photosDetail: "En fazla dördü CV’nizde yer alır",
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
};
const mostSteps = 3;

/** How much of a CV is there, and what would help the most. */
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

/** The photos have a page of their own. */
export function PhotosCard() {
  const { language } = useLanguage();
  const { href, icon, [language]: title } = areas.photos;
  return (
    <Card>
      <Rows>
        <Row
          icon={icon}
          title={title}
          detail={copy[language].photosDetail}
          href={href}
        />
      </Rows>
    </Card>
  );
}
