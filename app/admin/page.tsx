"use client";

import { Mail, NotebookPen, Ship } from "lucide-react";
import { useLanguage } from "../components/LanguageProvider";
import { Card, Row, Rows } from "../components/ui/Card";
import { Page, PageHeader } from "../components/ui/Page";

const copy = {
  en: {
    title: "Administration",
    dashboard: "Dashboard",
    messages: "Contact messages",
    messagesText: "What people write through the contact form",
    yachts: "Yachts",
    yachtsText: "All yachts with their captains; pause invitations",
    blog: "Blog",
    blogText: "Write and publish articles",
  },
  tr: {
    title: "Yönetim",
    dashboard: "Panel",
    messages: "İletişim mesajları",
    messagesText: "İletişim formundan gelen mesajlar",
    yachts: "Yatlar",
    yachtsText: "Bütün yatlar ve kaptanları; davetleri durdurma",
    blog: "Blog",
    blogText: "Yazı yazma ve yayınlama",
  },
} as const;

/** Only links: every page behind them checks the account itself. */
export default function AdministrationPage() {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: "/dashboard", label: c.dashboard }}
      />
      <Card>
        <Rows>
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
        </Rows>
      </Card>
    </Page>
  );
}
