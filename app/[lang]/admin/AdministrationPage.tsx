"use client";

import { BellRing, Bug, Flag, Mail, NotebookPen, Ship } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { Card, Pill, Row, Rows } from "../../components/ui/Card";
import { Page, PageHeader } from "../../components/ui/Page";
import type { AdminOverview } from "../../lib/adminReports";
import { useMemberData } from "../../lib/memberApi";

const copy = {
  en: {
    title: "Administration",
    dashboard: "Dashboard",
    reports: "Reports",
    reportsText: "What members report to BlueDeck",
    open: (count: number) => `${count} open`,
    fresh: (count: number) => `${count} new`,
    messages: "Support messages",
    messagesText: "What people write on the support page",
    yachts: "Yachts",
    yachtsText: "All yachts with their captains; pause invitations",
    blog: "Blog",
    blogText: "Write and publish articles",
    mails: "E-mail notifications",
    mailsText: "The service that sends them; switch it on and off",
    errors: "Site errors",
    errorsText: "Where something broke on the site",
  },
  tr: {
    title: "Yönetim",
    dashboard: "Panel",
    reports: "Şikâyetler",
    reportsText: "Üyelerden gelen şikâyetler",
    open: (count: number) => `${count} açık`,
    fresh: (count: number) => `${count} yeni`,
    messages: "Destek mesajları",
    messagesText: "Destek sayfasından gelen mesajlar",
    yachts: "Yatlar",
    yachtsText: "Bütün yatlar ve kaptanları; davetleri durdurma",
    blog: "Blog",
    blogText: "Yazı yazma ve yayınlama",
    mails: "E-posta bildirimleri",
    mailsText: "E-postaları gönderen hizmet; açma ve kapatma",
    errors: "Site hataları",
    errorsText: "Sitede bozulan yerler",
  },
} as const;

/** Only links: every page behind them checks the account itself. */
export function AdministrationPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data } = useMemberData<AdminOverview>("/api/admin/overview");
  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: "/dashboard", label: c.dashboard }}
      />
      <Card>
        <Rows>
          <Row
            href="/admin/reports"
            icon={Flag}
            title={c.reports}
            detail={c.reportsText}
            trailing={
              data?.reports ? (
                <Pill tone="warning">{c.open(data.reports)}</Pill>
              ) : null
            }
          />
          <Row
            href="/admin/contact-messages"
            icon={Mail}
            title={c.messages}
            detail={c.messagesText}
            trailing={
              data?.messages ? (
                <Pill tone="info">{c.fresh(data.messages)}</Pill>
              ) : null
            }
          />
          <Row
            href="/admin/yachts"
            icon={Ship}
            title={c.yachts}
            detail={c.yachtsText}
          />
          <Row
            href="/admin/blog"
            icon={NotebookPen}
            title={c.blog}
            detail={c.blogText}
          />
          <Row
            href="/admin/mail-service"
            icon={BellRing}
            title={c.mails}
            detail={c.mailsText}
          />
          <Row
            href="/admin/site-errors"
            icon={Bug}
            title={c.errors}
            detail={c.errorsText}
            trailing={
              data?.siteErrors ? <Pill>{String(data.siteErrors)}</Pill> : null
            }
          />
        </Rows>
      </Card>
    </Page>
  );
}
