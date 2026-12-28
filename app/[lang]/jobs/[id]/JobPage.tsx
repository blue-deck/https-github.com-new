"use client";

import { Check, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { SaveButton } from "../../../components/SaveButton";
import { ListingHead } from "../../../components/search/ListingHead";
import { areas } from "../../../components/site/areas";
import { CheckList } from "../../../components/site/blocks";
import { SiteFooter } from "../../../components/site/SiteFooter";
import { Button } from "../../../components/ui/Button";
import {
  Card,
  CardBody,
  Facts,
  Tags,
  WrittenText,
} from "../../../components/ui/Card";
import { BackLink, Columns, Page, Stack } from "../../../components/ui/Page";
import { useShare } from "../../../components/ui/useShare";
import { formatCountryWithFlag } from "../../../lib/countries";
import { translatePhrase } from "../../../lib/i18n";
import {
  formatJobListingNumber,
  formatJobMinimumYachtExperience,
  formatJobRequiredLanguage,
  formatJobSmokerPolicy,
  formatJobTeamCoupleAnswer,
  formatJobVisa,
  formatJobVisibleTattooPolicy,
  formatJobYachtLength,
  formatJobYachtProgram,
  formatJobYachtType,
  type PublicJobPost,
} from "../../../lib/jobPosts";
import { formatJobSalary } from "../../../lib/jobSalary";
import { placeLabel } from "../../../lib/places";
import { departmentLabel, positionLabel } from "../../../lib/yachtLabels";
import { jobFacts } from "../jobFacts";
import { PostedDay } from "../PostedDay";
import {
  ApplyShortcut,
  JobApplicationPanel,
  JobSafety,
} from "./JobApplicationPanel";
import styles from "./job.module.css";

const copy = {
  en: {
    share: "Share",
    copied: "Link copied",
    listingNumber: "Job no.",
    about: "About the job",
    work: "The work",
    responsibilities: "Responsibilities",
    requirements: "Requirements",
    wanted: "Who they are looking for",
    teamCouple: "Couple or team",
    experience: "Yacht experience",
    languages: "Languages",
    smoker: "Smoking",
    tattoos: "Visible tattoos",
    skills: "Skills",
    strengths: "Strengths",
    certificates: "Certificates",
    visas: "Visas",
    yacht: "The yacht",
    brand: "Brand and model",
    type: "Type",
    length: "Length",
    use: "Use",
    flag: "Flag",
    buildYear: "Build year",
    crew: "Crew",
    benefits: "What they offer",
    application: "Your application",
  },
  tr: {
    share: "Paylaş",
    copied: "Bağlantı kopyalandı",
    listingNumber: "İlan no",
    about: "İş hakkında",
    work: "Yapılacak iş",
    responsibilities: "Sorumluluklar",
    requirements: "Beklentiler",
    wanted: "Aranan kişi",
    teamCouple: "Çift veya ekip",
    experience: "Yat deneyimi",
    languages: "Diller",
    smoker: "Sigara",
    tattoos: "Görünür dövme",
    skills: "Beceriler",
    strengths: "Güçlü yönler",
    certificates: "Sertifikalar",
    visas: "Vizeler",
    yacht: "Yat",
    brand: "Marka ve model",
    type: "Tür",
    length: "Uzunluk",
    use: "Kullanım",
    flag: "Bayrak",
    buildYear: "Yapım yılı",
    crew: "Mürettebat sayısı",
    benefits: "Sunulanlar",
    application: "Başvurunuz",
  },
};

/** One job post. Only what the employer has filled in is shown. */
export function JobPage({ job }: { job: PublicJobPost }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, share } = useShare();
  const address = `/jobs/${job.id}`;
  const position = positionLabel(job.position, language) || job.title;
  const salary = formatJobSalary(job.salary, language);
  const about = withoutMarks(job.description || job.summary);
  const option = (value: string) => translatePhrase(value, language);

  const lists = [
    { label: c.responsibilities, items: job.responsibilities },
    { label: c.requirements, items: job.requirements },
  ].filter(({ items }) => items.length);
  const wanted = [
    {
      label: c.teamCouple,
      value:
        job.candidateType !== "any" &&
        formatJobTeamCoupleAnswer(job.candidateType, language),
    },
    {
      label: c.experience,
      value:
        job.minimumYachtExperience !== null &&
        formatJobMinimumYachtExperience(job.minimumYachtExperience, language),
    },
    {
      label: c.languages,
      value: job.requiredLanguages
        .map((item) => formatJobRequiredLanguage(item, language))
        .join(", "),
    },
    {
      label: c.smoker,
      value:
        job.smokerPolicy !== "no_preference" &&
        formatJobSmokerPolicy(job.smokerPolicy, language),
    },
    {
      label: c.tattoos,
      value:
        job.visibleTattooPolicy !== "no_preference" &&
        formatJobVisibleTattooPolicy(job.visibleTattooPolicy, language),
    },
  ].filter(({ value }) => value);
  const qualities = [
    { label: c.skills, items: job.requiredSkills.map(option) },
    { label: c.strengths, items: job.requiredCharacteristics.map(option) },
    { label: c.certificates, items: job.requiredCertificates.map(option) },
    {
      label: c.visas,
      items: job.requiredVisas.map((visa) => formatJobVisa(visa, language)),
    },
  ].filter(({ items }) => items.length);
  const yacht = [
    { label: c.brand, value: job.yachtBrand },
    {
      label: c.type,
      value: job.yachtType && formatJobYachtType(job.yachtType, language),
    },
    {
      label: c.length,
      value:
        job.yachtLength !== null &&
        job.yachtLengthUnit &&
        formatJobYachtLength(job.yachtLength, job.yachtLengthUnit, language),
    },
    {
      label: c.use,
      value:
        job.yachtProgram && formatJobYachtProgram(job.yachtProgram, language),
    },
    {
      label: c.flag,
      value:
        job.yachtFlagCountryCode &&
        formatCountryWithFlag(job.yachtFlagCountryCode, language),
    },
    { label: c.buildYear, value: job.yachtBuildYear },
    { label: c.crew, value: job.crewMemberCount },
  ].filter(({ value }) => value);

  return (
    <>
      <Page>
        <BackLink href={areas.jobs.href} label={areas.jobs[language]} />
        <Columns
          sideStays
          head={
            <ListingHead
              title={position}
              detail={placeLabel(job.location, language)}
              facts={jobFacts(job, language)}
              actions={
                <>
                  <ApplyShortcut jobId={job.id} />
                  <SaveButton kind="jobs" id={job.id} page={address} />
                  <Button
                    icon={copied ? Check : Share2}
                    onClick={() =>
                      void share({ title: position, path: address })
                    }
                  >
                    {copied ? c.copied : c.share}
                  </Button>
                </>
              }
            >
              <div className={styles.terms}>
                {salary ? <strong>{salary}</strong> : null}
                <p>
                  {departmentLabel(job.department, language)} ·{" "}
                  {c.listingNumber} {formatJobListingNumber(job.listingNumber)}{" "}
                  · <PostedDay moment={job.publishedAt} />
                </p>
              </div>
            </ListingHead>
          }
          side={
            <div id="apply" tabIndex={-1} className={styles.apply}>
              <Card title={c.application}>
                <CardBody>
                  <JobApplicationPanel jobId={job.id} />
                </CardBody>
                <JobSafety jobId={job.id} />
              </Card>
            </div>
          }
        >
          {about ? (
            <Part title={c.about}>
              <WrittenText>{about}</WrittenText>
            </Part>
          ) : null}
          {lists.length ? (
            <Part title={c.work}>
              {lists.map(({ label, items }) => (
                <div key={label} className={styles.list}>
                  <h3>{label}</h3>
                  <CheckList items={items} />
                </div>
              ))}
            </Part>
          ) : null}
          {wanted.length || qualities.length ? (
            <Part title={c.wanted}>
              {wanted.length ? <Facts items={wanted} /> : null}
              {qualities.length ? <Tags groups={qualities} /> : null}
            </Part>
          ) : null}
          {yacht.length ? (
            <Part title={c.yacht}>
              <Facts items={yacht} />
            </Part>
          ) : null}
          {job.benefits.length ? (
            <Part title={c.benefits}>
              <CheckList items={job.benefits} />
            </Part>
          ) : null}
        </Columns>
      </Page>
      <SiteFooter />
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title}>
      <CardBody>
        <Stack>{children}</Stack>
      </CardBody>
    </Card>
  );
}

/** Some employers paste texts with the marks for bold letters. */
function withoutMarks(text: string) {
  return text
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1");
}
