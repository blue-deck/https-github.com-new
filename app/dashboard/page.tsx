"use client";

import {
  ArrowRight,
  BriefcaseBusiness,
  Camera,
  ClipboardCheck,
  ShipWheel,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { useLanguage } from "../components/LanguageProvider";
import { OwnPhoto } from "../components/OwnPhoto";
import { Page } from "../components/ui/Page";
import { ErrorState, Loading } from "../components/ui/State";
import { refreshAccountAccess, useAccountAccess } from "../lib/accountAccess";
import { accountType } from "../lib/accountTypes";
import { DashboardDeckEntry, DashboardInvitations } from "./DashboardDeck";
import { DashboardEntry } from "./DashboardEntry";
import {
  DashboardAdministration,
  DashboardMessages,
  ProfileHiddenNote,
} from "./DashboardMessages";
import TeamCouplePanel from "./TeamCouplePanel";
import styles from "./dashboard.module.css";

const copy = {
  en: {
    title: "Dashboard",
    profileText: "Crew ID, documents and CV.",
    photosText: "Choose the photos on your profile.",
    yachtsText: "Crew, checklists and documents on board.",
    openYachts: "Open my yachts",
    hiringText: "Your job posts and the people who applied.",
    applications: "My applications",
    applicationsText: "Your applications and saved job posts.",
  },
  tr: {
    title: "Panel",
    profileText: "Mürettebat kimliğiniz, belgeleriniz ve CV’niz.",
    photosText: "Profilinizde görünecek fotoğrafları seçin.",
    yachtsText: "Teknedeki ekip, kontrol listeleri ve belgeler.",
    openYachts: "Yatlarımı aç",
    hiringText: "İlanlarınız ve başvuranlar.",
    applications: "Başvurularım",
    applicationsText: "Başvurularınız ve kaydettiğiniz ilanlar.",
  },
} as const;

/** Where a member starts: everything this account can do, and what waits. */
export default function DashboardPage() {
  const { language, t } = useLanguage();
  const c = copy[language];
  const account = useAccountAccess();

  useEffect(() => {
    if (account.status === "signed-out") window.location.replace("/login");
  }, [account.status]);

  if (account.status !== "ready") {
    return (
      <Page width="narrow" busy={account.status !== "unavailable"}>
        <h1 className="sr-only">{c.title}</h1>
        {account.status === "unavailable" ? (
          <ErrorState onRetry={refreshAccountAccess} />
        ) : (
          <Loading rows={5} />
        )}
      </Page>
    );
  }

  const { userId, person, capabilities } = account;
  const worksOnBoard = capabilities.canUseCrewWorkspace;
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`bd-app-page bd-page-gutter ${styles.page}`}
    >
      <div className={`bd-page-frame ${styles.shell}`}>
        <header className={styles.header}>
          <h1 className="sr-only" data-i18n-ignore>
            {c.title}
          </h1>
          <div className={styles.identity}>
            <OwnPhoto
              userId={userId}
              person={person}
              onProfile={worksOnBoard}
            />
            <div className={styles.identityDetails}>
              <p className={styles.name} data-i18n-ignore>
                {person.name || person.email}
              </p>
              <div className={styles.identityMore}>
                <span className={styles.role} data-i18n-ignore>
                  {accountType(capabilities.role, language).name}
                </span>
                {worksOnBoard ? <TeamCouplePanel /> : null}
              </div>
            </div>
          </div>
        </header>

        {worksOnBoard ? (
          <>
            {capabilities.profileHidden ? <ProfileHiddenNote /> : null}
            <DashboardInvitations />
            <div className={styles.personalLinks}>
              <DashboardDeckEntry />
              <DashboardEntry
                href="/profile"
                title={t("topbar.myProfile")}
                description={c.profileText}
                icon={UserRound}
              />
              <DashboardEntry
                href="/my-blue"
                title={t("topbar.myPhotos")}
                description={c.photosText}
                icon={Camera}
              />
            </div>
          </>
        ) : null}

        {capabilities.canManageYachts ? (
          <Link
            href="/yachts"
            className={styles.workspaceRibbon}
            data-i18n-ignore
          >
            <Image
              src="/media/dashboard-workspace-ribbon.webp"
              alt=""
              fill
              sizes="100vw"
              className={styles.workspaceImage}
            />
            <div className={styles.workspaceContent}>
              <ShipWheel className={styles.workspaceIcon} aria-hidden />
              <div className={styles.workspaceCopy}>
                <h2>{t("topbar.captainWorkspace")}</h2>
                <p>{c.yachtsText}</p>
                <span className={styles.workspaceAction} aria-hidden>
                  {c.openYachts}
                  <ArrowRight />
                </span>
              </div>
            </div>
          </Link>
        ) : null}

        <div className={styles.careerLinks}>
          {/* Also while posting is paused: the posts and applications stay. */}
          {capabilities.canManageYachts ? (
            <DashboardEntry
              href="/hiring"
              title={t("topbar.hiring")}
              description={c.hiringText}
              icon={BriefcaseBusiness}
            />
          ) : null}
          {capabilities.canApplyToJobs ? (
            <DashboardEntry
              href="/portal/applications"
              title={c.applications}
              description={c.applicationsText}
              icon={ClipboardCheck}
            />
          ) : null}
          <DashboardMessages />
        </div>

        {person.isAdmin ? (
          <div className={styles.adminLinks}>
            <DashboardAdministration />
          </div>
        ) : null}
      </div>
    </main>
  );
}
