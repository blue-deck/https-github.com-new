"use client";

import { BellRing, Flag, Mail, NotebookPen, Ship } from "lucide-react";
import { useLanguage } from "../components/LanguageProvider";
import { Card, Pill, Row, Rows } from "../components/ui/Card";
import { Page, PageHeader } from "../components/ui/Page";
import { useMemberData } from "../lib/memberApi";

const copy = {
  en: {
    title: "Administration",
    dashboard: "Dashboard",
    reports: "Reports",
    reportsText: "What members report to BlueDeck",
    open: (count: number) => `${count} open`,
    messages: "Support messages",
    messagesText: "What people write on the support page",
    yachts: "Yachts",
    yachtsText: "All yachts with their captains; pause invitations",
    blog: "Blog",
    blogText: "Write and publish articles",
    mails: "E-mail notifications",
    mailsText: "The service that sends them; switch it on and off",
  },
  tr: {
    title: "Yönetim",
    dashboard: "Panel",
    reports: "Şikâyetler",
    reportsText: "Üyelerden gelen şikâyetler",
    open: (count: number) => `${count} açık`,
    messages: "Destek mesajları",
    messagesText: "Destek sayfasından gelen mesajlar",
    yachts: "Yatlar",
    yachtsText: "Bütün yatlar ve kaptanları; davetleri durdurma",
    blog: "Blog",
    blogText: "Yazı yazma ve yayınlama",
    mails: "E-posta bildirimleri",
    mailsText: "E-postaları gönderen hizmet; açma ve kapatma",
  },
} as const;

/** Only links: every page behind them checks the account itself. */
export default function AdministrationPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data } = useMemberData<{ count: number }>("/api/admin/reports/count");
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
              data?.count ? (
                <Pill tone="warning">{c.open(data.count)}</Pill>
              ) : null
            }
          />
          <Row
            href="/admin/contact-messages"
            icon={Mail}
            title={c.messages}
            detail={c.messagesText}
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
        </Rows>
      </Card>
    </Page>
  );
}
