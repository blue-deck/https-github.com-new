"use client";

import {
  BriefcaseBusiness,
  IdCard,
  Paperclip,
  Pencil,
  Plus,
  Ship,
} from "lucide-react";
import type { ReactNode } from "react";
import { experienceTime } from "../../components/crewExperienceTexts";
import {
  crewChoiceLabel,
  crewProfileTexts,
  nationalityLabel,
} from "../../components/crewProfileTexts";
import { ExpiryPill } from "../../components/ExpiryPill";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  CardSection,
  Facts,
  Pill,
  Row,
  Rows,
  Tags,
  WrittenText,
} from "../../components/ui/Card";
import { useShowMore } from "../../components/ui/useShowMore";
import {
  maximumCvCertificates,
  type CrewCertificate,
} from "../../lib/crewCertificates";
import type { CrewExperience, CrewProfile } from "../../lib/crewProfile";
import type { ProfilePart } from "../../lib/crewProfileCompletion";
import { formatDay } from "../../lib/dates";
import { translatePhrase } from "../../lib/i18n";
import { placeLabel } from "../../lib/places";
import { positionLabel } from "../../lib/yachtLabels";
import styles from "./profile.module.css";

/** A window in which one part of the profile is changed. */
export type ProfileWindow =
  | { part: Exclude<ProfilePart, "photo" | "experience"> }
  | { part: "experience"; experience: CrewExperience | null }
  | { part: "certificate"; certificate: CrewCertificate | null };

const copy = {
  en: {
    add: "Add",
    edit: "Edit",
    missing: "Not added",
    basics: "Basics",
    phone: "Phone",
    email: "Email",
    basicsHint:
      "Only employers you apply to and the captain of your yacht see your phone number and email.",
    dateOfBirth: "Date of birth",
    personalHint:
      "Only the captain of your yacht sees your date of birth. Captains and yacht accounts see the rest in Find Crew.",
    about: "About me",
    aboutHint: "Introduce yourself in a few sentences.",
    experience: "Experience",
    experienceHint: "Add the yachts you worked on, and other work as well.",
    elsewhere: "Work elsewhere",
    documents: (count: number) =>
      count ? `Documents (${count})` : "Documents",
    documentsHint:
      "Add your passport, visas and certificates. BlueDeck reminds you before they expire.",
    onCv: "On your CV",
    notOnCv: "Not on your CV",
    file: "File added",
    noExpiry: "Does not expire",
    noDate: "No date",
    tooMany: `The first ${maximumCvCertificates} documents fit on the CV.`,
    languagesHint: "Add the languages you speak.",
    skills: "Skills and strengths",
    skillsHint: "Choose what you are good at.",
    wishes: "The job I am looking for",
    wishesHint: "Say which positions, yachts and regions would suit you.",
    positions: "Positions",
    yachts: "Yachts",
    regions: "Regions",
  },
  tr: {
    add: "Ekle",
    edit: "Düzenle",
    missing: "Eklenmedi",
    basics: "Temel bilgiler",
    phone: "Telefon",
    email: "E-posta",
    basicsHint:
      "Telefonunuzu ve e-postanızı yalnızca başvurduğunuz işverenler ile yatınızın kaptanı görür.",
    dateOfBirth: "Doğum tarihi",
    personalHint:
      "Doğum tarihinizi yalnızca yatınızın kaptanı görür. Diğerlerini kaptan ve yat hesapları Mürettebat Bul’da görür.",
    about: "Hakkımda",
    aboutHint: "Kendinizi birkaç cümleyle tanıtın.",
    experience: "Deneyim",
    experienceHint: "Çalıştığınız yatları ve diğer işlerinizi ekleyin.",
    elsewhere: "Yat dışında",
    documents: (count: number) => (count ? `Belgeler (${count})` : "Belgeler"),
    documentsHint:
      "Pasaportunuzu, vizelerinizi ve sertifikalarınızı ekleyin. BlueDeck süreleri dolmadan hatırlatır.",
    onCv: "CV’nizde",
    notOnCv: "CV’nizde değil",
    file: "Dosyası var",
    noExpiry: "Süresi dolmaz",
    noDate: "Tarih yok",
    tooMany: `CV’ye ilk ${maximumCvCertificates} belge sığar.`,
    languagesHint: "Konuştuğunuz dilleri ekleyin.",
    skills: "Beceriler ve güçlü yönler",
    skillsHint: "İyi olduğunuz konuları seçin.",
    wishes: "Aradığım iş",
    wishesHint: "Size uygun pozisyonları, yatları ve bölgeleri belirtin.",
    positions: "Pozisyonlar",
    yachts: "Yatlar",
    regions: "Bölgeler",
  },
} as const;

type Open = ((window: ProfileWindow) => void) | undefined;

/** The parts of a profile. Each opens the window in which it is changed. */
export function ProfileCards({
  profile,
  onOpen,
}: {
  profile: CrewProfile;
  /** Left out while nothing can be changed. */
  onOpen: Open;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const labels = crewProfileTexts[language];
  const own = (value: string) => translatePhrase(value, language);
  const chosen = (words: string[]) =>
    words.map((word) => crewChoiceLabel(word, language));
  const facts = (items: Array<[label: string, value: string]>) => (
    <Facts
      items={items.map(([label, value]) => ({
        label,
        value: value || <span className={styles.missing}>{c.missing}</span>,
      }))}
    />
  );
  const tags = (groups: Array<[label: string, words: string[]]>) => (
    <Tags
      groups={groups
        .filter(([, items]) => items.length)
        .map(([label, items]) => ({ label, items }))}
    />
  );
  const change = (
    part: Exclude<ProfileWindow["part"], "experience" | "certificate">,
  ) => onOpen && (() => onOpen({ part }));

  return (
    <>
      <Part title={c.basics} filled onChange={change("basics")}>
        <CardBody>
          {facts([
            [labels.location, placeLabel(profile.location, language)],
            [
              labels.nationality,
              nationalityLabel(profile.nationality, language),
            ],
            [c.phone, profile.phone],
            [c.email, profile.email],
          ])}
        </CardBody>
        <CardFooter>
          <CardHint>{c.basicsHint}</CardHint>
        </CardFooter>
      </Part>
      <Part
        title={c.about}
        filled={Boolean(profile.about)}
        hint={c.aboutHint}
        onChange={change("about")}
      >
        <CardBody>
          <WrittenText>{profile.about}</WrittenText>
        </CardBody>
      </Part>
      <Experiences experiences={profile.experiences} onOpen={onOpen} />
      <Certificates certificates={profile.certificates} onOpen={onOpen} />
      <Part title={labels.personalDetails} filled onChange={change("personal")}>
        <CardBody>
          {facts([
            [c.dateOfBirth, formatDay(profile.dateOfBirth, language)],
            [labels.gender, own(profile.gender)],
            [labels.maritalStatus, own(profile.maritalStatus)],
            [labels.height, profile.heightCm ? `${profile.heightCm} cm` : ""],
            [labels.weight, profile.weightKg ? `${profile.weightKg} kg` : ""],
            [labels.smoker, own(profile.smoker)],
            [labels.visibleTattoos, own(profile.visibleTattoos)],
          ])}
        </CardBody>
        <CardFooter>
          <CardHint>{c.personalHint}</CardHint>
        </CardFooter>
      </Part>
      <Part
        title={labels.languages}
        filled={profile.languages.length > 0}
        hint={c.languagesHint}
        onChange={change("languages")}
      >
        <CardBody>
          {facts(
            profile.languages.map(({ name, level }) => [own(name), own(level)]),
          )}
        </CardBody>
      </Part>
      <Part
        title={c.skills}
        filled={profile.skills.length + profile.strengths.length > 0}
        hint={c.skillsHint}
        onChange={change("skills")}
      >
        <CardBody>
          {tags([
            [labels.skills, chosen(profile.skills)],
            [labels.characteristics, chosen(profile.strengths)],
          ])}
        </CardBody>
      </Part>
      <Part
        title={c.wishes}
        filled={
          profile.seekingPositions.length +
            profile.employmentTypes.length +
            profile.workPreferences.length +
            profile.preferredRegions.length >
          0
        }
        hint={c.wishesHint}
        onChange={change("wishes")}
      >
        <CardBody>
          {tags([
            [
              c.positions,
              profile.seekingPositions.map((position) =>
                positionLabel(position, language),
              ),
            ],
            [labels.employmentTypes, chosen(profile.employmentTypes)],
            [c.yachts, chosen(profile.workPreferences)],
            [c.regions, chosen(profile.preferredRegions)],
          ])}
        </CardBody>
      </Part>
    </>
  );
}

/** One part of the profile, or a hint while there is nothing in it yet. */
function Part({
  title,
  filled,
  hint,
  adds = !filled,
  onChange,
  children,
}: {
  title: string;
  filled: boolean;
  hint?: string;
  /** For a list: the button adds to it, a tap on an entry changes that one. */
  adds?: boolean;
  onChange: (() => void) | undefined;
  children: ReactNode;
}) {
  const c = copy[useLanguage().language];
  const action = adds ? c.add : c.edit;
  return (
    <Card
      title={title}
      actions={
        onChange ? (
          <Button
            size="small"
            icon={adds ? Plus : Pencil}
            aria-label={`${title}: ${action}`}
            onClick={onChange}
          >
            {action}
          </Button>
        ) : null
      }
    >
      {filled ? (
        children
      ) : (
        <CardBody>
          <CardHint>{hint}</CardHint>
        </CardBody>
      )}
    </Card>
  );
}

function Experiences({
  experiences,
  onOpen,
}: {
  /** What somebody does now comes first, then the latest. */
  experiences: CrewExperience[];
  onOpen: Open;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const rows = (list: CrewExperience[]) => (
    <Rows>
      {list.map((experience) => (
        <Row
          key={experience.id}
          icon={experience.elsewhere ? BriefcaseBusiness : Ship}
          photo={experience.photo}
          title={experience.name}
          detail={[
            positionLabel(experience.position, language),
            experienceTime(experience, language),
          ]
            .filter(Boolean)
            .join(" · ")}
          onClick={onOpen && (() => onOpen({ part: "experience", experience }))}
        />
      ))}
    </Rows>
  );
  const elsewhere = experiences.filter((experience) => experience.elsewhere);
  const onYachts = experiences.filter((experience) => !experience.elsewhere);
  return (
    <Part
      adds
      title={c.experience}
      filled={experiences.length > 0}
      hint={c.experienceHint}
      onChange={
        onOpen && (() => onOpen({ part: "experience", experience: null }))
      }
    >
      {onYachts.length ? rows(onYachts) : null}
      {elsewhere.length ? (
        <CardSection title={c.elsewhere}>{rows(elsewhere)}</CardSection>
      ) : null}
    </Part>
  );
}

/** The papers of a crew member: what they are, until when, and their file. */
function Certificates({
  certificates,
  onOpen,
}: {
  /** In the order of the CV. */
  certificates: CrewCertificate[];
  onOpen: Open;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { shown, more } = useShowMore(certificates);
  const onCv = certificates.filter((certificate) => certificate.onCv).length;
  return (
    <Part
      adds
      title={c.documents(certificates.length)}
      filled={certificates.length > 0}
      hint={c.documentsHint}
      onChange={
        onOpen && (() => onOpen({ part: "certificate", certificate: null }))
      }
    >
      <Rows>
        {shown.map((certificate) => (
          <Row
            key={certificate.id}
            icon={certificate.hasFile ? Paperclip : IdCard}
            title={translatePhrase(certificate.name, language)}
            detail={[
              certificate.onCv ? c.onCv : c.notOnCv,
              certificate.hasFile ? c.file : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            trailing={
              certificate.neverExpires ? (
                <Pill>{c.noExpiry}</Pill>
              ) : certificate.validUntil ? (
                <ExpiryPill date={certificate.validUntil} />
              ) : (
                <Pill>{c.noDate}</Pill>
              )
            }
            onClick={
              onOpen && (() => onOpen({ part: "certificate", certificate }))
            }
          />
        ))}
      </Rows>
      {more}
      {onCv > maximumCvCertificates ? (
        <CardFooter>
          <CardHint>{c.tooMany}</CardHint>
        </CardFooter>
      ) : null}
    </Part>
  );
}
