"use client";

import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Camera,
  Eye,
  Globe2,
  LockKeyhole,
} from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { formatCrewExperienceDuration } from "../lib/crewExperience";
import type { CrewPersonalDetails } from "../lib/crewPersonalDetails";
import { translatePhrase, type Language } from "../lib/i18n";
import type { EmployerJobApplicationDetails } from "../lib/jobApplications";
import { positionLabel } from "../lib/yachtLabels";
import { AccessibleImageLightbox } from "./AccessibleImageLightbox";
import cardStyles from "./CrewCandidateCard.module.css";
import { crewProfileTexts } from "./crewProfileTexts";
import { useLanguage } from "./LanguageProvider";
import { Card, CardBody, Facts, Tags } from "./ui/Card";
import { Stack } from "./ui/Page";

const crewExperienceLabels = {
  en: { yacht: "Yacht", other: "Other" },
  tr: { yacht: "Yat", other: "Diğer" },
} as const;

export type CrewCandidateCardProfile = {
  displayName: string;
  initials: string;
  profilePhotoUrl: string;
  currentPosition: string;
  nationality: string;
  experienceYears: number;
  yachtExperienceYears?: number;
  otherExperienceYears?: number;
  premiumProfile: boolean;
  availabilityStatus?: string;
};

export type CrewCandidateCardCopy = {
  /** Set while the name is masked; adds the lock next to it. */
  nameLocked?: string;
  crewMember: string;
  premium: string;
  nationality: string;
  notProvided: string;
  availableToStart: string;
  experience: string;
  lessThanOneYear: string;
  years: string;
  noExperience: string;
  viewProfile: string;
};

type CrewProfile = Pick<
  EmployerJobApplicationDetails["candidate"],
  | "displayName"
  | "initials"
  | "profilePhotoUrl"
  | "currentPosition"
  | "premiumProfile"
  | "experienceYears"
  | "referenceCount"
  | "professionalSummary"
  | "galleryPhotos"
  | "nationality"
  | "location"
  | "skills"
  | "characteristics"
  | "seekingPositions"
  | "workPreferences"
  | "employmentTypes"
  | "preferredLocations"
  | "languages"
> & {
  hasTeamCouple?: boolean;
  yachtExperienceYears?: number;
  otherExperienceYears?: number;
};

/** One person in the list of Find Crew. */
export function CrewCandidateCard({
  candidate,
  availabilityValue,
  copy,
  profileHref,
  language,
}: {
  candidate: CrewCandidateCardProfile;
  availabilityValue: string;
  copy: CrewCandidateCardCopy;
  profileHref: string;
  language: Language;
}) {
  const titleId = useId();
  return (
    <article
      aria-labelledby={titleId}
      className={`bd-listing-card ${cardStyles.card}`}
    >
      <div className={cardStyles.content}>
        <div className={cardStyles.header}>
          <CandidateAvatar
            profilePhotoUrl={candidate.profilePhotoUrl}
            displayName={candidate.displayName}
            initials={candidate.initials}
            className={cardStyles.avatar}
            textClassName={cardStyles.initials}
            mediaSize={256}
            decorative
          />
          <div className={cardStyles.identity}>
            <div className={cardStyles.nameAndRole}>
              <div className={cardStyles.nameRow}>
                <h3 id={titleId} data-i18n-ignore className={cardStyles.name}>
                  {candidate.displayName}
                  {copy.nameLocked ? (
                    <span className="sr-only"> — {copy.nameLocked}</span>
                  ) : null}
                </h3>
                {copy.nameLocked ? (
                  <LockKeyhole className={cardStyles.lock} aria-hidden />
                ) : null}
                {candidate.premiumProfile ? (
                  <span className={cardStyles.premium} title={copy.premium}>
                    <BadgeCheck aria-hidden />
                    <span className="sr-only">{copy.premium}</span>
                  </span>
                ) : null}
              </div>
              <p data-i18n-ignore className={cardStyles.position}>
                {positionLabel(candidate.currentPosition, language) ||
                  copy.crewMember}
              </p>
            </div>
          </div>
        </div>
        <dl className={cardStyles.facts}>
          <NavyTicketFact
            icon={<Globe2 />}
            label={copy.nationality}
            value={candidate.nationality || copy.notProvided}
          />
          <NavyTicketFact
            icon={<CalendarDays />}
            label={copy.availableToStart}
            value={
              <CrewAvailabilityBadge
                status={candidate.availabilityStatus}
                label={availabilityValue || copy.notProvided}
              />
            }
          />
          <NavyTicketFact
            icon={<Anchor />}
            label={copy.experience}
            value={candidateExperienceValue(
              candidate,
              language,
              profileExperienceLabel(
                candidate.experienceYears,
                copy.years,
                copy.lessThanOneYear,
                copy.noExperience,
              ),
            )}
          />
        </dl>
        <div className={cardStyles.actions}>
          <Link
            href={profileHref}
            aria-label={`${copy.viewProfile}: ${candidate.displayName}`}
            className={`bd-focus bd-primary-action ${cardStyles.action}`}
          >
            <span className="inline-flex items-center gap-2">
              <Eye className="h-5 w-5" aria-hidden />
              {copy.viewProfile}
            </span>
            <ArrowRight
              className="h-5 w-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
              aria-hidden
            />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function CrewAvailabilityBadge({
  status,
  label,
}: {
  status?: string;
  label: string;
}) {
  const statusClass =
    status === "Available"
      ? "bd-status-available"
      : status === "In 1 week" || status === "In 1 month"
        ? "bd-status-pending"
        : "bd-status-neutral";

  return (
    <span
      className={`${statusClass} inline-flex max-w-full items-center rounded-full border px-2.5 py-1 text-xs font-semibold leading-4`}
    >
      {label}
    </span>
  );
}

function NavyTicketFact({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className={cardStyles.fact}>
      <dt>
        <span className={cardStyles.factIcon} aria-hidden>
          {icon}
        </span>
        {label}
      </dt>
      <dd data-i18n-ignore>{value}</dd>
    </div>
  );
}

/**
 * The profile of one person, in Find Crew and in an application. What the
 * viewer may do with it stands right below the head.
 */
export function CrewProfileView({
  profile,
  personal,
  personalNote,
  nameHidden = false,
  actions,
  children,
}: {
  profile: CrewProfile;
  /** Left out when the viewer may not see these details. */
  personal?: CrewPersonalDetails | null;
  personalNote?: ReactNode;
  /** Shows a lock next to a shortened name. */
  nameHidden?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const { language } = useLanguage();
  const c = crewProfileTexts[language];
  const own = (value: string) => translatePhrase(value, language);
  const groups = [
    { label: c.skills, items: profile.skills },
    { label: c.characteristics, items: profile.characteristics },
    { label: c.seekingPositions, items: profile.seekingPositions },
    { label: c.employmentTypes, items: profile.employmentTypes },
    { label: c.workPreferences, items: profile.workPreferences },
    { label: c.preferredLocations, items: profile.preferredLocations },
  ].filter((group) => group.items.length);

  const details = [
    { label: c.nationality, value: profile.nationality },
    { label: c.location, value: profile.location },
    ...(personal
      ? [
          { label: c.gender, value: own(personal.gender) },
          { label: c.maritalStatus, value: own(personal.maritalStatus) },
          {
            label: c.height,
            value: personal.heightCm ? `${personal.heightCm} cm` : "",
          },
          {
            label: c.weight,
            value: personal.weightKg ? `${personal.weightKg} kg` : "",
          },
          { label: c.smoker, value: own(personal.smoker) },
          { label: c.visibleTattoos, value: own(personal.visibleTattoos) },
        ]
      : []),
    {
      label: c.teamCouple,
      value: profile.hasTeamCouple ? c.teamCoupleConnected : "",
    },
  ].filter((detail) => detail.value);

  return (
    <Stack>
      <CrewProfileHead
        profile={profile}
        nameHidden={nameHidden}
        language={language}
      />
      {actions}
      {profile.galleryPhotos.length ? (
        <CrewProfileGallery profile={profile} language={language} />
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
            <Stack>
              {groups.map((group) => (
                <Tags
                  key={group.label}
                  label={group.label}
                  items={group.items.map((item) => own(item))}
                />
              ))}
            </Stack>
          </CardBody>
        </Card>
      ) : null}
      {children}
    </Stack>
  );
}

function CrewProfileHead({
  profile,
  nameHidden,
  language,
}: {
  profile: CrewProfile;
  nameHidden: boolean;
  language: Language;
}) {
  const c = crewProfileTexts[language];
  return (
    <section className="relative isolate grid overflow-hidden rounded-2xl border border-[#e0e8ef] bg-[radial-gradient(ellipse_at_45%_55%,rgba(115,205,214,0.42),rgba(221,242,243,0.2)_26%,transparent_50%),linear-gradient(115deg,#ddf2f3_0%,#f7fbfc_54%,#ffffff_100%)] shadow-[0_4px_18px_rgba(7,31,60,0.045)] lg:min-h-[340px] lg:grid-cols-[minmax(0,0.49fr)_minmax(0,0.51fr)]">
      <HorizonSweepBackdrop />
      <div className="relative isolate z-10 flex min-h-[300px] overflow-hidden bg-[radial-gradient(circle_at_15%_8%,rgba(103,232,249,0.12),transparent_36%),linear-gradient(135deg,#061a33,#0b5361)] text-white sm:min-h-[330px] lg:min-h-[340px] lg:overflow-visible lg:bg-none">
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-4 py-7 min-[360px]:gap-4 min-[360px]:px-5 min-[390px]:gap-5 sm:gap-6 sm:px-7 sm:py-8 lg:px-7 xl:px-9">
            <CandidateAvatar
              profilePhotoUrl={profile.profilePhotoUrl}
              displayName={profile.displayName}
              initials={profile.initials}
              className="h-20 w-20 rounded-full border-[3px] border-[#061a33] ring-2 ring-cyan-300/85 ring-offset-2 ring-offset-[#08263d] shadow-[0_18px_38px_-24px_rgba(0,0,0,0.8)] min-[360px]:h-24 min-[360px]:w-24 min-[390px]:h-28 min-[390px]:w-28 sm:h-32 sm:w-32 xl:h-36 xl:w-36"
              textClassName="text-xl sm:text-2xl"
              mediaSize={320}
              eager
            />

            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <p className="min-w-0 text-[9px] font-black uppercase tracking-[0.2em] text-cyan-200 sm:text-[10px] sm:tracking-[0.24em]">
                  {c.kicker}
                </p>
                {profile.premiumProfile ? (
                  <span
                    className="inline-flex shrink-0 text-cyan-100"
                    title={c.completeProfile}
                  >
                    <BadgeCheck
                      className="h-[18px] w-[18px] sm:h-5 sm:w-5"
                      aria-hidden
                    />
                    <span className="sr-only">{c.completeProfile}</span>
                  </span>
                ) : null}
              </div>

              <div className="mt-3 flex min-w-0 items-start gap-2 sm:mt-4 sm:gap-3">
                <h1
                  id="crew-profile-heading"
                  className="min-w-0 break-words text-[clamp(1.2rem,6.5vw,2.25rem)] font-bold leading-[1.05] tracking-[-0.035em] min-[390px]:text-[clamp(1.4rem,7vw,2.25rem)] sm:text-4xl lg:text-[2rem] xl:text-[2.55rem]"
                >
                  {profile.displayName}
                </h1>
                {nameHidden ? (
                  <LockKeyhole
                    className="mt-0.5 h-4 w-4 shrink-0 text-white/55 sm:h-5 sm:w-5"
                    aria-hidden
                  />
                ) : null}
              </div>

              <p className="mt-4 inline-flex max-w-full break-words rounded-full border border-cyan-200/75 px-3.5 py-1.5 text-left text-[10px] font-black uppercase leading-4 tracking-[0.16em] text-cyan-100 sm:px-4 sm:text-xs">
                {positionLabel(profile.currentPosition, language) ||
                  c.anyPosition}
              </p>
            </div>
          </div>

          <dl className="mx-5 mb-5 grid grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] border-t border-cyan-100/25 min-[390px]:grid-cols-2 sm:mx-7 sm:mb-6 lg:mr-20">
            <HeadFact
              label={c.experience}
              value={candidateExperienceValue(
                profile,
                language,
                profileExperienceLabel(
                  profile.experienceYears,
                  c.years,
                  c.lessThanOneYear,
                  c.noExperience,
                ),
                true,
              )}
            />
            <HeadFact
              label={c.references}
              value={profile.referenceCount}
              divided
            />
          </dl>
        </div>
      </div>

      <div className="relative z-10 flex min-w-0 flex-col justify-center border-t border-cyan-100/80 bg-[linear-gradient(145deg,#e8f6f7,#ffffff)] px-5 py-8 sm:px-8 sm:py-10 lg:min-h-[340px] lg:border-0 lg:bg-none lg:pl-16 lg:pr-10 xl:pl-20 xl:pr-14">
        <h2 className="text-base font-bold text-[#071631]">{c.summary}</h2>
        <p className="mt-3 max-w-[68ch] whitespace-pre-line break-words text-sm leading-7 text-slate-600 [overflow-wrap:anywhere] sm:text-[15px]">
          {profile.professionalSummary || c.noSummary}
        </p>
      </div>
    </section>
  );
}

function CrewProfileGallery({
  profile,
  language,
}: {
  profile: CrewProfile;
  language: Language;
}) {
  const c = crewProfileTexts[language];
  const [open, setOpen] = useState<number | null>(null);
  const photos = profile.galleryPhotos;
  return (
    <Card title={c.gallery}>
      <CardBody>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {photos.map((photo, index) => (
            <GalleryPhoto
              key={`${photo}-${index}`}
              source={photo}
              label={c.openPhoto(index + 1, photos.length)}
              onOpen={() => setOpen(index)}
            />
          ))}
        </div>
      </CardBody>
      {open !== null && photos[open] ? (
        <AccessibleImageLightbox
          source={candidateMediaSource(photos[open], 1600, 1200)}
          imageAlt={`${profile.displayName}, ${c.photo(open + 1, photos.length)}`}
          dialogLabel={`${c.gallery}: ${c.photo(open + 1, photos.length)}`}
          closeLabel={c.closePhoto}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Card>
  );
}

function profileExperienceLabel(
  experienceYears: number,
  yearsLabel: string,
  lessThanOneYearLabel: string,
  noExperienceLabel: string,
) {
  if (experienceYears <= 0) return noExperienceLabel;
  if (experienceYears < 1) return lessThanOneYearLabel;
  return `${Math.floor(experienceYears)}+ ${yearsLabel}`;
}

function candidateExperienceValue(
  candidate: {
    yachtExperienceYears?: number;
    otherExperienceYears?: number;
  },
  language: "en" | "tr",
  fallback: string,
  prominent = false,
) {
  const yachtExperienceYears = isCrewExperienceYears(
    candidate.yachtExperienceYears,
  )
    ? candidate.yachtExperienceYears
    : null;
  const otherExperienceYears = isCrewExperienceYears(
    candidate.otherExperienceYears,
  )
    ? candidate.otherExperienceYears
    : null;
  if (yachtExperienceYears === null && otherExperienceYears === null) {
    return fallback;
  }

  const labels = crewExperienceLabels[language];
  const lines = [
    yachtExperienceYears !== null && yachtExperienceYears > 0
      ? `${labels.yacht}: ${formatCrewExperienceDuration(yachtExperienceYears, language)}`
      : "",
    otherExperienceYears !== null && otherExperienceYears > 0
      ? `${labels.other}: ${formatCrewExperienceDuration(otherExperienceYears, language)}`
      : "",
  ].filter(Boolean);

  if (!lines.length) return fallback;

  return (
    <span
      className={`block space-y-0.5 ${prominent ? "text-sm font-black leading-5 sm:text-base" : "text-sm font-semibold leading-5"}`}
    >
      {lines.map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    </span>
  );
}

function isCrewExperienceYears(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function CandidateAvatar({
  profilePhotoUrl,
  displayName,
  initials,
  className,
  textClassName,
  mediaSize = 420,
  decorative = false,
  eager = false,
}: {
  profilePhotoUrl: string;
  displayName: string;
  initials: string;
  className: string;
  textClassName: string;
  mediaSize?: number;
  decorative?: boolean;
  eager?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [profilePhotoUrl]);

  if (profilePhotoUrl && !imageFailed) {
    return (
      <span
        className={`relative flex shrink-0 overflow-hidden bg-slate-100 ${className}`}
      >
        <img
          src={candidateMediaSource(profilePhotoUrl, mediaSize, mediaSize)}
          alt={decorative ? "" : `${displayName} profile photo`}
          className="h-full w-full object-cover"
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center bg-[linear-gradient(145deg,#d8f8ff,#73bffc)] font-black text-[#071631] ${className} ${textClassName}`}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : `${displayName} profile placeholder`}
    >
      {initials || "BD"}
    </span>
  );
}

function GalleryPhoto({
  source,
  label,
  onOpen,
}: {
  source: string;
  label: string;
  onOpen: () => void;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className="grid aspect-[4/3] place-items-center rounded-2xl bg-slate-100 text-slate-400"
        aria-hidden
      >
        <Camera className="h-7 w-7" />
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="bd-focus group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-2xl bg-slate-100"
      aria-label={label}
      aria-haspopup="dialog"
    >
      <img
        src={candidateMediaSource(source, 720, 540)}
        alt=""
        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </button>
  );
}

function candidateMediaSource(source: string, width: number, height: number) {
  if (
    /^\/api\/employer\/job-posts\/[0-9a-f-]+\/applications\/[0-9a-f-]+\/media\?/i.test(
      source,
    ) ||
    /^\/api\/find-crew\/[a-z0-9_-]+\/media\?/i.test(source)
  ) {
    return source;
  }
  if (source.startsWith("https://")) return source;

  const search = new URLSearchParams({
    src: source,
    w: String(width),
    h: String(height),
    fit: "cover",
  });
  return `/api/cv-image?${search.toString()}`;
}

function HeadFact({
  label,
  value,
  divided = false,
}: {
  label: string;
  value: ReactNode;
  divided?: boolean;
}) {
  return (
    <div
      className={`min-w-0 px-3 py-4 min-[390px]:px-4 sm:px-5 ${divided ? "border-l border-cyan-100/30" : ""}`}
    >
      <dt className="text-[9px] font-black uppercase tracking-[0.18em] text-cyan-200 sm:text-[10px]">
        {label}
      </dt>
      <dd className="mt-1 break-words text-lg font-semibold tabular-nums text-white sm:text-xl">
        {value}
      </dd>
    </div>
  );
}

function HorizonSweepBackdrop() {
  return (
    <svg
      viewBox="0 0 1000 400"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient
          id="crew-horizon-sweep-gradient"
          x1="0"
          y1="0"
          x2="1"
          y2="0"
        >
          <stop offset="0" stopColor="#061a33" />
          <stop offset="0.7" stopColor="#083f4d" />
          <stop offset="1" stopColor="#0b5361" />
        </linearGradient>
      </defs>
      <path
        d="M0 0H555C505 38 486 110 468 194C447 291 423 356 385 400H0Z"
        fill="url(#crew-horizon-sweep-gradient)"
      />
    </svg>
  );
}
