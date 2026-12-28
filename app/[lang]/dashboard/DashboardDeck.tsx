"use client";

import { Ship } from "lucide-react";
import { InvitationOffer } from "../../components/invitations/InvitationOffer";
import { useLanguage } from "../../components/LanguageProvider";
import { areas } from "../../components/site/areas";
import type { CrewWorkspace } from "../../lib/crewWorkspace";
import { useMemberData } from "../../lib/memberApi";
import { positionLabel } from "../../lib/yachtLabels";
import { DashboardEntry } from "./DashboardEntry";
import styles from "./dashboard.module.css";

const copy = {
  en: {
    description: "Yacht invitations, checklists and shared documents.",
    toDo: (count: number) => `${count} to do`,
  },
  tr: {
    description: "Yat davetleri, kontrol listeleri ve paylaşılan belgeler.",
    toDo: (count: number) => `${count} yapılacak`,
  },
} as const;

// The same address as in My Deck: opening it afterwards shows it at once.
function useCrewWorkspace() {
  return useMemberData<{ workspace: CrewWorkspace }>("/api/crew/workspace").data
    ?.workspace;
}

/** Waiting yacht invitations, to be answered without leaving the dashboard. */
export function DashboardInvitations() {
  const invitations = useCrewWorkspace()?.invitations || [];
  return invitations.length ? (
    <div className={styles.invitations} data-i18n-ignore>
      {invitations.map((invitation) => (
        <InvitationOffer key={invitation.token} invitation={invitation} />
      ))}
    </div>
  ) : null;
}

export function DashboardDeckEntry() {
  const { language } = useLanguage();
  const c = copy[language];
  const workspace = useCrewWorkspace();
  const yachts = workspace?.yachts || [];
  const open = workspace?.checklists.length || 0;
  return (
    <DashboardEntry
      href="/crew/tasks"
      title={areas.deck[language]}
      description={
        yachts.length === 1
          ? [yachts[0].name, positionLabel(yachts[0].position, language)]
              .filter(Boolean)
              .join(" · ")
          : yachts.map((yacht) => yacht.name).join(", ") || c.description
      }
      icon={Ship}
      badge={open ? c.toDo(open) : undefined}
    />
  );
}
