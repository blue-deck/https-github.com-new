import type { ReactNode } from "react";
import {
  BriefcaseBusiness,
  Mail,
  MapPin,
  Phone,
  UserRound,
} from "lucide-react";
import { BlueDeckMark } from "../../components/BlueDeckLogo";
import { CrewBackLink } from "../../components/CrewBackLink";
import { CvScaleFrame } from "../../components/CvScaleFrame";
import {
  crewExperienceBreakdownFromDateRanges,
  formatCrewExperienceDuration,
} from "../../lib/crewExperience";
import { referencesForExperience, unlinkedExperienceReferences } from "../../lib/crewExperienceReferences";
import {
  cvContactHref,
  otherWorkExperienceMarker,
  primaryPosition,
  splitExperienceDescription,
  stringArray,
  text,
  type CrewCvDocumentData,
  type CrewCvRow as Row,
} from "../../lib/crewCvFormat";
import { absoluteSiteUrl } from "../../lib/site";

type LanguageEntry = {
  name: string;
  level: string;
};

// Presentation of the full Crew CV. It only receives data the server released
// after canViewCrewCv; CV-only photos arrive through mediaSource.
export function CrewCvDocument({
  cv,
  mediaSource,
}: {
  cv: CrewCvDocumentData;
  mediaSource: (source: string) => string;
}) {
  const { profile, documents, experiences, references } = cv;
  const publicCrewId = text(profile, "public_crew_id");
  const name = text(profile, "full_name") || "Crew Member";
  const position = primaryPosition(profile);
  const languages = languageEntries(profile.languages);
  const visibleSkills = [
    ...stringArray(profile.personal_skills),
    ...stringArray(profile.personal_characteristics),
  ];
  const preferenceGroups = [
    { label: "Employment types", items: stringArray(profile.employment_types) },
    { label: "Preferred hiring regions", items: stringArray(profile.preferred_locations) },
    { label: "Work preferences", items: stringArray(profile.work_preferences) },
  ].filter((group) => group.items.length > 0);
  const cleanReferences = publicReferenceEntries(references);
  const standaloneReferences = unlinkedExperienceReferences(experiences, cleanReferences);
  const yachtExperiences = experiences.filter(
    (experience) => publicExperienceKind(experience) === "yacht",
  );
  const otherExperiences = experiences.filter(
    (experience) => publicExperienceKind(experience) === "other",
  );
  const experienceBreakdown = publicExperienceBreakdown(experiences);
  const professionalSummary =
    text(profile, "bio") ||
    `I am a ${position.toLowerCase()} looking for a professional yacht opportunity. I am reliable, guest-focused and ready to contribute to a well-run crew.`;

  return (
    <main className="bd-cv-public-page min-h-screen bg-[#eef3f4] px-4 py-6 text-slate-950 sm:px-6 lg:px-8 print:p-0">
      <nav aria-label="CV navigation" className="bd-cv-public-navigation mx-auto mb-3 flex max-w-[980px] items-center justify-between gap-4 print:hidden">
        <a href={absoluteSiteUrl("/")} className="bd-cv-mobile-brand items-center gap-2.5">
          <BlueDeckMark className="h-9 w-12 !rounded-none !border-0 !bg-transparent !shadow-none" imageClassName="!p-0" />
          <span>
            <span className="block text-[10px] font-black tracking-[0.12em] text-[#173f4a]">BlueDeck.app</span>
            <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">Crew CV</span>
          </span>
        </a>
        <CrewBackLink href={`/crew/${encodeURIComponent(publicCrewId)}/gallery`} className="ml-auto">
          Back
        </CrewBackLink>
      </nav>
      <CvScaleFrame responsiveOnMobile>
      <section id="bluedeck-cv" className="bd-cv-root bd-cv-public-sheet mx-auto w-[980px] max-w-none overflow-hidden rounded-[24px] border border-[#b9c8cd] bg-white shadow-2xl shadow-slate-950/14 print:rounded-none print:border-0 print:shadow-none">
        <section className="bd-cv-mobile-hero" aria-labelledby="bd-cv-mobile-name">
          <div className="bd-cv-mobile-profile">
            <div className="bd-cv-mobile-avatar">
              {text(profile, "profile_photo_url") ? (
                <img
                  src={text(profile, "profile_photo_url")}
                  alt={`${name} profile photo`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#edf3f5] text-[#2d7482]">
                  <UserRound className="h-12 w-12" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#8ed8e6]">
                Verified Crew Profile
              </p>
              <h1
                id="bd-cv-mobile-name"
                className="mt-2 break-words text-3xl font-black uppercase leading-tight text-white"
                data-i18n-ignore
              >
                {name}
              </h1>
              <p className="mt-2 text-sm font-bold uppercase tracking-[0.12em] text-white/80">
                {position}
              </p>
            </div>
          </div>
          <dl className="bd-cv-mobile-facts">
            <div>
              <dt>Current location</dt>
              <dd>{text(profile, "location") || "-"}</dd>
            </div>
            <div>
              <dt>Nationality</dt>
              <dd>{text(profile, "nationality") || "-"}</dd>
            </div>
          </dl>
        </section>

        <div className="bd-cv-mobile-details">
          <PersonalDetails profile={profile} />
          <CvContactDetails profile={profile} />
        </div>

        <div className="bd-cv-layout grid min-h-[1120px] grid-cols-[320px_1fr] bg-white print:min-h-0 print:grid-cols-[300px_1fr]">
          <aside className="bd-cv-sidebar relative bg-[#e7ecee] px-7 pb-8 pt-56 text-[#242a31] print:pt-56">
            <CvSidebarSignature />
            <div className="bd-cv-avatar absolute right-[-42px] top-8 z-20 h-44 w-44 translate-x-0 overflow-hidden rounded-full border-[10px] border-white bg-white shadow-xl shadow-slate-950/12">
              {text(profile, "profile_photo_url") ? (
                <img
                  src={text(profile, "profile_photo_url")}
                  alt={`${name} profile photo`}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-full bg-[#edf3f5] text-[#2d7482]">
                  <UserRound className="h-16 w-16" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="bd-cv-side-stack space-y-8">
              <div className="bd-cv-desktop-details space-y-8">
                <PersonalDetails profile={profile} />
                <CvContactDetails profile={profile} />
              </div>

              <SideSection title="Language">
                <div className="space-y-3">
                  {languages.length ? (
                    languages.map((language) => (
                      <div key={language.name}>
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="font-black text-[#242a31]">{language.name}</span>
                          <span className="font-semibold text-[#2d7482]">{language.level}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#cfd9de]">
                          <div className="h-full rounded-full bg-[#173f4a]" style={{ width: languageLevelWidth(language.level) }} />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-[#6b747a]">No languages added yet.</p>
                  )}
                </div>
              </SideSection>

              <SideSection title="Skills & Characteristics">
                <Pills items={visibleSkills} />
              </SideSection>

              <SideSection title="Preferences">
                {preferenceGroups.length > 0 ? (
                  <div className="space-y-3.5">
                    {preferenceGroups.map((group) => (
                      <div key={group.label}>
                        <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-[#2d7482]">{group.label}</p>
                        <Pills items={group.items} />
                      </div>
                    ))}
                  </div>
                ) : <Pills items={[]} />}
              </SideSection>

              <SideSection title="Documents & Certificates" className="bd-cv-documents-section">
                <div className="space-y-2">
                  {documents.length === 0 && <p className="text-sm text-[#6b747a]">No CV documents selected.</p>}
                  {documents.map((document) => (
                    <div key={text(document, "id") || text(document, "document_type")} className="bd-cv-document-row rounded-lg border border-[#c7d2d6] bg-white px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-[12px] font-black leading-4 text-[#06111f]">{text(document, "document_type") || "Document"}</p>
                          <p className="mt-0.5 text-[9px] font-black uppercase tracking-[0.1em] text-[#7a858b]">{text(document, "category") || "Certificate"}</p>
                          {text(document, "issuer") && <p className="mt-1 break-words text-[10px] font-semibold text-[#5a6870]">{text(document, "issuer")}</p>}
                        </div>
                        <p className="shrink-0 text-right text-[10px] font-black text-[#2d7482]">
                          {boolean(document, "no_expiry") ? "No expiry" : formatCvDate(text(document, "expiry_date"))}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </SideSection>
            </div>
          </aside>

          <section className="bd-cv-content min-w-0 bg-white">
            <header className="bd-cv-header relative bg-transparent pb-3 pt-8 text-white print:py-9">
              <div className="bd-cv-name-band mr-10 -ml-10 flex min-h-[150px] items-center rounded-r-full bg-[#20242a] px-8 py-5 pl-28 shadow-lg shadow-slate-950/10">
                <div className="min-w-0 max-w-full">
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#8ed8e6]">Verified Crew Profile</p>
                  <h1 className="bd-cv-crew-name mt-3 block max-w-full break-words whitespace-normal font-black uppercase leading-tight text-white" style={crewNameStyle(name)}>{name}</h1>
                  <p className="mt-3 break-words text-lg font-semibold tracking-[0.26em] text-white/82">{position}</p>
                </div>
              </div>
            </header>

            <div className="bd-cv-main p-8 print:p-7">
              <CvSection title="About Me" className="mt-0">
                <p className="rounded-2xl border border-[#d8e2e6] bg-[#f6f8f8] p-4 text-[14px] leading-7 text-[#3d454c]">
                  {professionalSummary}
                </p>
              </CvSection>

              {yachtExperiences.length > 0 && (
                <PublicExperienceSection
                  title="Yacht Experience"
                  duration={formatCrewExperienceDuration(experienceBreakdown.yachtYears, "en")}
                  experiences={yachtExperiences}
                  references={cleanReferences}
                  kind="yacht"
                  mediaSource={mediaSource}
                />
              )}

              {otherExperiences.length > 0 && (
                <PublicExperienceSection
                  title="Other Experience"
                  duration={formatCrewExperienceDuration(experienceBreakdown.otherYears, "en")}
                  experiences={otherExperiences}
                  references={cleanReferences}
                  kind="other"
                  indexOffset={yachtExperiences.length}
                  mediaSource={mediaSource}
                />
              )}

              {experiences.length === 0 && (
                <CvSection title="Experience" icon={<BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />}>
                  <p className="rounded-xl border border-dashed border-[#c7d2d6] bg-[#f6f8f8] p-5 text-sm text-[#5a6870]">
                    No experience added yet.
                  </p>
                </CvSection>
              )}

            {standaloneReferences.length > 0 && (
              <CvSection title="References">
                <div className="bd-cv-standalone-references grid grid-cols-2 gap-3">
                  {standaloneReferences.map((reference) => (
                    <div key={text(reference, "id") || text(reference, "vessel") || text(reference, "company")} className="rounded-xl border border-[#c7d2d6] bg-[#f6f8f8] p-4">
                      <p className="font-black text-[#06111f]">{publicReferenceDisplayName(reference)}</p>
                      <p className="mt-1 text-sm font-semibold text-[#2d7482]">
                        {[text(reference, "role"), text(reference, "vessel") || text(reference, "company")].filter(Boolean).join(" / ") || "Yacht reference"}
                      </p>
                      <ReferenceContactDetails reference={reference} />
                    </div>
                  ))}
                </div>
              </CvSection>
            )}

            <footer className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-400">
              CV generated from the crew member’s BlueDeck profile.
            </footer>
            </div>
          </section>
        </div>
      </section>
      </CvScaleFrame>
    </main>
  );
}

type PublicExperienceKind = "yacht" | "other";

function experienceText(row: Row, key: string) {
  if (key === "description") return splitExperienceDescription(text(row, "description")).description.trim();
  if (key === "yacht_type" || key === "yacht_program" || key === "yacht_size" || key === "location") {
    return text(row, key) || splitExperienceDescription(text(row, "description")).meta[key] || "";
  }

  return text(row, key);
}

function publicExperienceKind(row: Row): PublicExperienceKind {
  const explicitKind = text(row, "experience_kind");
  if (explicitKind === "other") return "other";
  if (explicitKind === "yacht") return "yacht";

  const yachtType = experienceText(row, "yacht_type");
  const yachtProgram = experienceText(row, "yacht_program");
  return yachtType === otherWorkExperienceMarker || yachtProgram.toLowerCase() === "other work"
    ? "other"
    : "yacht";
}

function publicExperienceBreakdown(experiences: Row[]) {
  return crewExperienceBreakdownFromDateRanges(
    experiences.map((experience) => ({
      yacht_type:
        publicExperienceKind(experience) === "other"
          ? otherWorkExperienceMarker
          : "",
      start_date: text(experience, "start_date"),
      end_date: text(experience, "end_date"),
    })),
  );
}

function shouldBreakBeforeExperience(index: number) {
  return index >= 2 && (index - 2) % 3 === 0;
}

function boolean(row: Row, key: string) {
  return row[key] === true;
}

function languageEntries(value: unknown): LanguageEntry[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const entry = item as Record<string, unknown>;
      const name = typeof entry.name === "string" ? entry.name.trim() : "";
      const level = typeof entry.level === "string" ? entry.level.trim() : "";
      return name ? { name, level: level || "Intermediate" } : null;
    })
    .filter((item): item is LanguageEntry => Boolean(item));
}

function formatCvDate(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

function yachtNameFontSize(value: string) {
  const length = value.trim().length;
  if (length <= 12) return "15px";
  if (length <= 18) return "14px";
  if (length <= 26) return "12.5px";
  if (length <= 34) return "11.5px";
  return "10.5px";
}

function crewNameStyle(value: string) {
  const length = value.trim().replace(/\s+/g, " ").length;
  if (length <= 16) return { fontSize: "38px", letterSpacing: "0.055em" };
  if (length <= 24) return { fontSize: "34px", letterSpacing: "0.04em" };
  if (length <= 34) return { fontSize: "29px", letterSpacing: "0.025em" };
  if (length <= 46) return { fontSize: "24px", letterSpacing: "0.01em" };
  if (length <= 60) return { fontSize: "20px", letterSpacing: "0" };
  return { fontSize: "17px", letterSpacing: "0" };
}

function formatDateRange(start?: string, end?: string) {
  const startText = formatCvDate(start);
  const endText = end ? formatCvDate(end) : "Present";
  if (startText === "-" && endText === "Present") return "Present";
  return `${startText} - ${endText}`;
}

function publicReferenceEntries(references: Row[]) {
  return references.filter((reference) =>
    Boolean(
      text(reference, "name") || text(reference, "phone") || text(reference, "email") || text(reference, "role") ||
        text(reference, "vessel") ||
        text(reference, "company"),
    ),
  );
}

function publicReferenceDisplayName(reference: Row) {
  return (
    text(reference, "name") ||
    text(reference, "company") ||
    text(reference, "vessel") ||
    "Reference available on request"
  );
}

function languageLevelWidth(level: string) {
  const normalized = level.toLowerCase();
  if (normalized.includes("native")) return "100%";
  if (normalized.includes("fluent")) return "88%";
  if (normalized.includes("advanced")) return "76%";
  if (normalized.includes("intermediate")) return "58%";
  if (normalized.includes("basic")) return "34%";
  return "50%";
}

function PublicExperienceSection({
  title,
  duration,
  experiences,
  references,
  kind,
  indexOffset = 0,
  mediaSource,
}: {
  title: string;
  duration: string;
  experiences: Row[];
  references: Row[];
  kind: PublicExperienceKind;
  indexOffset?: number;
  mediaSource: (source: string) => string;
}) {
  return (
    <CvSection
      title={title}
      badge={duration}
      icon={<BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />}
    >
      <div className="bd-cv-experience-list space-y-4">
        {experiences.map((experience, index) => {
          const experienceReferences = referencesForExperience(experience, references);
          const organizationName =
            text(experience, "yacht_name") || (kind === "yacht" ? "Yacht" : "Company");
          const metadata = kind === "yacht"
            ? [
                experienceText(experience, "yacht_type"),
                experienceText(experience, "yacht_program"),
                experienceText(experience, "yacht_size"),
              ].filter(Boolean)
            : [];

          return (
            <article
              key={text(experience, "id") || `${organizationName}-${text(experience, "start_date")}`}
              className={`bd-cv-experience overflow-hidden rounded-2xl border border-[#cbd8dd] bg-white shadow-sm shadow-slate-950/5 ${shouldBreakBeforeExperience(index + indexOffset) ? "bd-cv-experience-break-before" : ""}`}
            >
              <div className="bd-cv-experience-grid grid grid-cols-[136px_1fr] items-stretch">
                <div className="bd-cv-experience-meta h-full border-r border-[#d8e2e6] bg-white p-3">
                  {mediaSource(text(experience, "photo_url")) ? (
                    <img
                      src={mediaSource(text(experience, "photo_url"))}
                      alt={`${organizationName} ${kind === "yacht" ? "yacht" : "professional"} work experience`}
                      className="h-24 w-full rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#f5f8f9,#e8f0f2)] text-[#78909a]">
                      <BriefcaseBusiness className="h-7 w-7" aria-hidden="true" />
                    </div>
                  )}
                  <div className="mt-3">
                    {metadata.length > 0 && (
                      <p className="mt-1 text-[10px] font-black uppercase leading-4 tracking-[0.08em] text-[#6b747a]">
                        {metadata.join(" / ")}
                      </p>
                    )}
                    <p className="mt-1 text-[12px] font-semibold leading-5 text-[#2d7482]">
                      {formatDateRange(text(experience, "start_date"), text(experience, "end_date"))}
                    </p>
                    {experienceText(experience, "location") && (
                      <p className="mt-1 flex items-start gap-1.5 text-[10px] font-black uppercase leading-4 tracking-[0.06em] text-[#2d7482]">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{experienceText(experience, "location")}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="bd-cv-experience-body h-full bg-white p-4">
                  <div className="bd-cv-experience-titlebar mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[#d8e2e6] pb-3">
                    <h2
                      className="min-w-0 break-words font-black uppercase leading-tight text-[#06111f]"
                      style={{ fontSize: yachtNameFontSize(organizationName) }}
                    >
                      {organizationName}
                    </h2>
                    <span className="inline-flex shrink-0 rounded-md bg-[#173f4a] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.08em] text-white">
                      {text(experience, "position") || "Position"}
                    </span>
                  </div>
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6b7b84]">Duties</p>
                  <p className="mt-2 text-[13px] leading-5 text-[#364650]">
                    {experienceText(experience, "description") || "Responsibilities and duties will appear here."}
                  </p>
                  <PublicExperienceReferences references={experienceReferences} kind={kind} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </CvSection>
  );
}

function CvSection({
  title,
  badge,
  icon,
  children,
  className = "mt-6",
}: {
  title: string;
  badge?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`bd-cv-section ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-4 border-b border-[#b9c8cd] pb-2">
        <h2 className="flex items-center gap-2 text-[13px] font-black uppercase tracking-[0.14em] text-[#06111f]">
          {icon}
          {title}
        </h2>
        {badge && <span className="rounded-full bg-[#173f4a] px-3 py-1 text-[11px] font-black text-white shadow-sm shadow-[#173f4a]/20">{badge}</span>}
      </div>
      {children}
    </section>
  );
}

function SideSection({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`bd-cv-side-section ${className}`}>
      <div className="mb-3 flex items-center gap-4">
        <h2 className="text-[14px] font-black uppercase tracking-[0.2em] text-[#242a31]">{title}</h2>
        <div className="h-px flex-1 bg-[#242a31]/45" />
      </div>
      {children}
    </section>
  );
}

function CvSidebarSignature() {
  return (
    <div className="bd-cv-sidebar-signature absolute left-7 top-6 z-10 flex max-w-[176px] items-center gap-3">
      <BlueDeckMark className="h-10 w-14 !rounded-none !border-0 !bg-transparent !shadow-none" imageClassName="!p-0" />
      <div className="min-w-0">
        <p className="text-[9px] font-black uppercase leading-3 tracking-[0.22em] text-[#2d7482]">BlueDeck.app</p>
        <p className="mt-0.5 text-[10px] font-bold uppercase leading-3 tracking-[0.16em] text-[#59666d]">Crew CV</p>
      </div>
    </div>
  );
}

function PersonalDetails({ profile }: { profile: Row }) {
  const birthDate = text(profile, "date_of_birth");
  return (
    <SideSection title="Personal details" className="bd-cv-profile-section">
      <dl className="bd-cv-personal-details space-y-2.5">
        {birthDate ? (
          <SidebarLine label="Date of birth" value={new Date(`${birthDate}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} />
        ) : null}
        <SidebarLine label="Nationality" value={text(profile, "nationality") || "-"} />
        <SidebarLine label="Gender" value={text(profile, "gender") || "-"} />
        <SidebarLine label="Marital status" value={text(profile, "marital_status") || "-"} />
        <SidebarLine label="Height" value={profile.height_cm ? `${profile.height_cm} cm` : "-"} />
        <SidebarLine label="Weight" value={profile.weight_kg ? `${profile.weight_kg} kg` : "-"} />
        <SidebarLine label="Smoker" value={text(profile, "smoker") || "-"} />
        <SidebarLine label="Visible tattoos" value={text(profile, "visible_tattoos") || "-"} />
      </dl>
    </SideSection>
  );
}

function CvContactDetails({ profile }: { profile: Row }) {
  return (
    <SideSection title="Contact">
      <div className="space-y-1 text-[13px] font-semibold text-[#3d454c]">
        <ContactLine kind="phone" value={text(profile, "phone")} />
        <ContactLine kind="email" value={text(profile, "email")} />
        {text(profile, "location") && (
          <p className="flex items-start gap-2.5 py-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7482]" aria-hidden="true" />
            <span className="min-w-0 break-words">{text(profile, "location")}</span>
          </p>
        )}
      </div>
    </SideSection>
  );
}

function ContactLine({ kind, value }: { kind: "phone" | "email"; value: string }) {
  if (!value) return null;
  const href = cvContactHref(kind, value);
  const content = <>
    {kind === "phone"
      ? <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7482]" aria-hidden="true" />
      : <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7482]" aria-hidden="true" />}
    <span className="min-w-0 break-words [overflow-wrap:anywhere]" data-i18n-ignore>{value}</span>
  </>;
  return href ? (
    <a href={href} className="bd-focus flex min-h-11 items-start gap-2.5 rounded-md py-2.5 underline decoration-[#2d7482]/30 underline-offset-4 transition hover:text-[#2d7482]">{content}</a>
  ) : <p className="flex items-start gap-2.5 py-2.5">{content}</p>;
}

function ReferenceContactDetails({ reference }: { reference: Row }) {
  return (
    <div className="mt-2 text-xs font-semibold text-[#5a6870]">
      <ContactLine kind="phone" value={text(reference, "phone")} />
      <ContactLine kind="email" value={text(reference, "email")} />
    </div>
  );
}

function SidebarLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="bd-cv-personal-field grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-[#cbd7dc] pb-2 text-[13px] last:border-b-0 last:pb-0">
      <dt className="font-semibold text-[#6b747a]">{label}</dt>
      <dd className="break-words text-right font-black text-[#242a31]">{value}</dd>
    </div>
  );
}

function PublicExperienceReferences({
  references,
  kind,
}: {
  references: Row[];
  kind: PublicExperienceKind;
}) {
  if (references.length === 0) return null;

  return (
    <div className="bd-cv-reference-list mt-3 border-t border-[#c7d2d6] pt-3">
      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#2d7482]">Reference</p>
      <div className="mt-2 grid">
        {references.map((reference) => (
          <div key={text(reference, "id") || text(reference, "vessel") || text(reference, "company")} className="bd-cv-reference-card border-t border-[#e2e8eb] py-2 first:border-t-0 first:pt-0 last:pb-0">
            <p className="text-[13px] font-black text-[#06111f]">{publicReferenceDisplayName(reference)}</p>
            <p className="mt-1 text-xs font-semibold text-[#2d7482]">
              {[text(reference, "role"), text(reference, "vessel") || text(reference, "company")].filter(Boolean).join(" / ") || (kind === "yacht" ? "Yacht reference" : "Professional reference")}
            </p>
            <ReferenceContactDetails reference={reference} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Pills({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">No items added yet.</p>;

  return (
    <div className="bd-cv-pill-list flex flex-wrap gap-2">
      {items.map((item, index) => (
        <span key={`${item}-${index}`} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-700">
          {item}
        </span>
      ))}
    </div>
  );
}
