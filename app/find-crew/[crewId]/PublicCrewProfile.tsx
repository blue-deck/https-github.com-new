"use client";

import { ArrowLeft, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CrewCandidateEmployerProfileOverview,
  CrewCandidateProfileBody,
} from "../../components/CrewCandidatePresentation";
import { CrewPortalAccessLink } from "../../components/CrewPortalAccessLink";
import { useLanguage } from "../../components/LanguageProvider";
import { useAccountAccess } from "../../lib/accountAccess";
import {
  isCrewPersonalDetails,
  type CrewPersonalDetails,
} from "../../lib/crewPersonalDetails";
import type { DiscoverableCrewProfile } from "../../lib/findCrewData";
import { supabase } from "../../lib/supabase";

const copy = {
  en: {
    profileNavigation: "Crew profile navigation",
    backToSearch: "Back to crew search",
    candidateProfile: "Crew profile",
    premiumProfile: "Premium profile",
    roleFallback: "Yacht crew",
    gallery: "Blue Gallery",
    galleryHelp: "Selected professional photos shared by this crew member.",
    galleryPhoto: "gallery photo",
    openGalleryPhoto: "Open gallery photo",
    closeGalleryPhoto: "Close photo preview",
    noGalleryPhotos: "This crew member has not added gallery photos yet.",
    years: "years",
    lessThanOneYear: "Less than 1 year",
    noExperience: "Not added",
    experiences: "Experience",
    references: "References",
    documents: "Documents",
    personalDetails: "Personal details",
    gender: "Gender",
    maritalStatus: "Marital status",
    height: "Height",
    weight: "Weight",
    smoker: "Smoker",
    visibleTattoos: "Visible tattoos",
    nationality: "Nationality",
    location: "Location",
    notProvided: "Not provided",
    personalDetailsHidden:
      "Height, weight, marital status and similar details are shown only to captain and yacht accounts.",
    logIn: "Log in",
    professionalSummary: "Professional summary",
    noProfessionalSummary: "No professional summary has been added yet.",
    skillsCharacteristics: "Skills & characteristics",
    skillsHelp:
      "Skills, strengths and career preferences shared by this crew member.",
    skills: "Skills",
    characteristics: "Characteristics",
    seekingPositions: "Seeking positions",
    workPreferences: "Work preferences",
    employmentTypes: "Employment types",
    preferredLocations: "Preferred hiring regions",
    languages: "Languages",
    noLanguages: "No language information has been added yet.",
    teamCouple: "Team/Couple",
    teamCoupleConnected: "Confirmed Team/Couple connection",
    teamCoupleHelp:
      "This crew member has at least one accepted Team/Couple connection. Each crew member remains a separate profile in search results.",
    crewPortal: "Crew Portal / CV",
    crewPortalTitle: "Full Crew Portal and CV",
    crewPortalHelp:
      "The full CV, contact details and Crew Portal gallery are not public. Create an account to continue; full CV and contact access will soon be available with a paid BlueDeck membership.",
    crewPortalUnavailable: "The Crew Portal is unavailable for this profile.",
    openCrewPortal: "Open Crew Portal / CV",
    privacyNote:
      "Full names, stored contact fields, document files and reference identities are not included here. Photos and selected professional profile fields are public.",
  },
  tr: {
    profileNavigation: "Mürettebat profili gezinmesi",
    backToSearch: "Mürettebat aramasına dön",
    candidateProfile: "Crew profili",
    premiumProfile: "Premium profil",
    roleFallback: "Yat mürettebatı",
    gallery: "Blue Gallery",
    galleryHelp:
      "Bu crew üyesinin paylaştığı seçilmiş profesyonel fotoğraflar.",
    galleryPhoto: "galeri fotoğrafı",
    openGalleryPhoto: "Galeri fotoğrafını aç",
    closeGalleryPhoto: "Fotoğraf önizlemesini kapat",
    noGalleryPhotos: "Bu crew üyesi henüz galeri fotoğrafı eklememiş.",
    years: "yıl",
    lessThanOneYear: "1 yıldan az",
    noExperience: "Eklenmedi",
    experiences: "Deneyim",
    references: "Referans",
    documents: "Doküman",
    personalDetails: "Kişisel bilgiler",
    gender: "Cinsiyet",
    maritalStatus: "Medeni durum",
    height: "Boy",
    weight: "Kilo",
    smoker: "Sigara kullanımı",
    visibleTattoos: "Görünür dövme",
    nationality: "Uyruk",
    location: "Konum",
    notProvided: "Belirtilmedi",
    personalDetailsHidden:
      "Boy, kilo, medeni durum ve benzeri bilgiler yalnızca kaptan ve yat hesaplarına gösterilir.",
    logIn: "Giriş yap",
    professionalSummary: "Profesyonel özet",
    noProfessionalSummary: "Henüz profesyonel özet eklenmemiş.",
    skillsCharacteristics: "Beceriler ve özellikler",
    skillsHelp:
      "Bu crew üyesinin paylaştığı beceriler, güçlü yönler ve kariyer tercihleri.",
    skills: "Beceriler",
    characteristics: "Kişisel özellikler",
    seekingPositions: "Aranan pozisyonlar",
    workPreferences: "Çalışma tercihleri",
    employmentTypes: "Çalışma türleri",
    preferredLocations: "Tercih edilen çalışma bölgeleri",
    languages: "Diller",
    noLanguages: "Henüz dil bilgisi eklenmemiş.",
    teamCouple: "Team/Couple",
    teamCoupleConnected: "Onaylı Team/Couple bağlantısı",
    teamCoupleHelp:
      "Bu crew üyesinin kabul edilmiş en az bir Team/Couple bağlantısı var. Arama sonuçlarında her crew üyesi ayrı profil olarak gösterilir.",
    crewPortal: "Crew Portal / CV",
    crewPortalTitle: "Tam Crew Portal ve CV",
    crewPortalHelp:
      "Tam CV, iletişim bilgileri ve Crew Portal galerisi herkese açık değildir. Devam etmek için hesap oluşturun; tam CV ve iletişim erişimi yakında ücretli BlueDeck üyeliğiyle açılacak.",
    crewPortalUnavailable: "Bu profil için Crew Portal kullanılamıyor.",
    openCrewPortal: "Crew Portal / CV’yi aç",
    privacyNote:
      "Tam adlar, kayıtlı iletişim alanları, doküman dosyaları ve referans kimlikleri burada gösterilmez. Fotoğraflar ve seçili profesyonel profil alanları herkese açıktır.",
  },
} as const;

/** Loads the details the server releases only to accounts that can hire. */
function useCrewPersonalDetails(crewId: string) {
  const account = useAccountAccess();
  const allowed = account.capabilities?.canSeeCrewPersonalDetails === true;
  const [loaded, setLoaded] = useState<{
    key: string;
    details: CrewPersonalDetails;
  } | null>(null);
  const key = allowed ? `${account.userId}:${crewId}` : "";

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();

    async function loadDetails() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token || controller.signal.aborted) return;
      const response = await fetch(
        `/api/find-crew/${encodeURIComponent(crewId)}/details`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
          signal: controller.signal,
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        details?: unknown;
      } | null;
      if (response.ok && isCrewPersonalDetails(payload?.details)) {
        setLoaded({ key, details: payload.details });
      }
    }

    // The rest of the profile stays readable when these details do not load.
    loadDetails().catch(() => undefined);
    return () => controller.abort();
  }, [crewId, key]);

  return {
    details: key && loaded?.key === key ? loaded.details : null,
    hidden:
      account.status === "signed-out" ||
      (account.status === "ready" && !allowed),
    signedOut: account.status === "signed-out",
  };
}

export function PublicCrewProfile({
  profile,
}: {
  profile: DiscoverableCrewProfile;
}) {
  const { language } = useLanguage();
  const p = copy[language];
  const personal = useCrewPersonalDetails(profile.crewId);

  return (
    <section
      data-i18n-ignore
      aria-labelledby="crew-profile-heading"
      className="border-b border-slate-200 bg-slate-50/70"
    >
      <div className="bd-page-frame bd-page-gutter mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
        <nav aria-label={p.profileNavigation}>
          <Link
            href="/find-crew"
            className="bd-focus inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-black text-slate-700 transition hover:border-cyan-500 hover:text-cyan-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {p.backToSearch}
          </Link>
        </nav>

        <article className="mt-6 overflow-hidden rounded-[26px] border border-white/15 bg-[#f6f9fd] shadow-2xl shadow-slate-950/10 sm:rounded-[34px]">
          <CrewCandidateEmployerProfileOverview
            candidate={profile}
            copy={p}
            kicker={p.candidateProfile}
            titleId="crew-profile-heading"
            premiumLabel={p.premiumProfile}
            roleFallback={p.roleFallback}
            headingLevel="h1"
            reserveTrailingActionSpace={false}
            experienceLanguage={language}
            appearance="horizon-sweep"
          />

          <CrewCandidateProfileBody
            candidate={{ ...profile, personal: personal.details }}
            copy={p}
            variant="public"
            sectionHeadingLevel="h2"
            experienceLanguage={language}
            personalDetailsNote={
              personal.hidden ? (
                <p className="mt-3 text-xs leading-5 text-slate-600">
                  {p.personalDetailsHidden}
                  {personal.signedOut ? (
                    <>
                      {" "}
                      <Link
                        href={`/login?next=${encodeURIComponent(`/find-crew/${profile.crewId}`)}`}
                        className="bd-focus font-black text-cyan-800 underline underline-offset-4"
                      >
                        {p.logIn}
                      </Link>
                    </>
                  ) : null}
                </p>
              ) : null
            }
          >
            <section className="rounded-[26px] border border-cyan-100 bg-[linear-gradient(135deg,#ffffff,#edf9fc)] p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-800">
                    {p.crewPortal}
                  </p>
                  <h2 className="mt-2 text-xl font-black text-[#071631]">
                    {p.crewPortalTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {profile.portalAvailable
                      ? p.crewPortalHelp
                      : p.crewPortalUnavailable}
                  </p>
                </div>
                {profile.portalAvailable && profile.publicCrewId ? (
                  <CrewPortalAccessLink
                    publicCrewId={profile.publicCrewId}
                    returnCrewId={profile.crewId}
                    className="bd-focus inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#071631] px-5 text-sm font-black text-white shadow-lg shadow-[#071631]/15 transition hover:bg-[#0d3e72]"
                  >
                    {p.openCrewPortal}
                  </CrewPortalAccessLink>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex min-h-12 shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-5 text-sm font-black text-slate-500"
                  >
                    <LockKeyhole className="h-4 w-4" aria-hidden />
                    {p.openCrewPortal}
                  </button>
                )}
              </div>
            </section>
            <p className="rounded-2xl border border-cyan-100 bg-cyan-50/70 p-4 text-xs leading-5 text-cyan-950">
              {p.privacyNote}
            </p>
          </CrewCandidateProfileBody>
        </article>
      </div>
    </section>
  );
}
