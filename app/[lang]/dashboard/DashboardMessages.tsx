"use client";

import { MessageCircle, ShieldCheck } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { areas } from "../../components/site/areas";
import { ButtonLink } from "../../components/ui/Button";
import { Note } from "../../components/ui/State";
import type { AdminOverview } from "../../lib/adminReports";
import { useMemberData } from "../../lib/memberApi";
import { unreadAddress, type UnreadOverview } from "../../lib/notifications";
import { DashboardEntry } from "./DashboardEntry";
import styles from "./dashboard.module.css";

const copy = {
  en: {
    messages: "Messages",
    messagesText: "About applications, invitations and yachts.",
    news: (count: number) => `${count} new`,
    administrationText: "Messages, reports, yachts and the blog.",
    reports: (count: number) => (count === 1 ? "1 report" : `${count} reports`),
    hiddenTitle: "Your profile is not shown at the moment",
    hiddenText:
      "BlueDeck took it out of Find Crew after checking a report. Write to us if you think this is a mistake.",
    support: "Contact support",
  },
  tr: {
    messages: "Mesajlar",
    messagesText: "Başvuru, davet ve yat yazışmalarınız.",
    news: (count: number) => `${count} yeni`,
    administrationText: "Mesajlar, şikâyetler, yatlar ve blog.",
    reports: (count: number) => `${count} şikâyet`,
    hiddenTitle: "Profiliniz şu anda gösterilmiyor",
    hiddenText:
      "BlueDeck bir şikâyeti inceledikten sonra profilinizi Mürettebat Bul’dan kaldırdı. Bir yanlışlık olduğunu düşünüyorsanız bize yazın.",
    support: "Desteğe yazın",
  },
} as const;

export function DashboardMessages() {
  const { language } = useLanguage();
  const c = copy[language];
  const news = useMemberData<UnreadOverview>(unreadAddress).data?.conversations;
  return (
    <DashboardEntry
      href="/messages"
      title={c.messages}
      description={c.messagesText}
      icon={MessageCircle}
      badge={news ? c.news(news) : undefined}
    />
  );
}

export function DashboardAdministration() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data } = useMemberData<AdminOverview>("/api/admin/overview");
  return (
    <DashboardEntry
      href="/admin"
      title={areas.administration[language]}
      description={c.administrationText}
      icon={ShieldCheck}
      badge={data?.reports ? c.reports(data.reports) : undefined}
    />
  );
}

/** Shown while BlueDeck has taken the own profile out of Find Crew. */
export function ProfileHiddenNote() {
  const c = copy[useLanguage().language];
  return (
    <div className={styles.invitations} data-i18n-ignore>
      <Note
        tone="warning"
        title={c.hiddenTitle}
        actions={
          <ButtonLink href="/support" size="small">
            {c.support}
          </ButtonLink>
        }
      >
        {c.hiddenText}
      </Note>
    </div>
  );
}
