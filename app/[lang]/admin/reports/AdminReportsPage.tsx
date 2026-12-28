"use client";

import {
  BriefcaseBusiness,
  ClipboardCheck,
  Flag,
  IdCard,
  LockKeyhole,
  MailQuestion,
  MessageCircle,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Card, Pill, Row, Rows, type Tone } from "../../../components/ui/Card";
import { Segments } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import {
  adminReportListSize,
  type AdminReport,
  type AdminReportList,
  type ReportOutcome,
} from "../../../lib/adminReports";
import { formatMoment } from "../../../lib/dates";
import type { Language } from "../../../lib/i18n";
import { useMemberData } from "../../../lib/memberApi";
import type { SubjectKind } from "../../../lib/memberSubjects";
import { reportReasonLabel, reportSubjectLabel } from "../../../lib/reportLabels";
import { ReportDecisionDialog } from "./ReportDecisionDialog";

const copy = {
  en: {
    title: "Reports",
    text: "What members report about profiles, job posts and messages. Decide within one day.",
    back: "Administration",
    denied: "This page is for BlueDeck administrators",
    show: "Show",
    open: "Open",
    closed: "Decided",
    noneOpen: "No open reports",
    noneOpenText: "When somebody reports something, it appears here.",
    noneClosed: "Nothing decided yet",
    more: `These are the latest ${adminReportListSize} reports.`,
    noName: "No name",
    lifted: "Taken back",
  },
  tr: {
    title: "Şikâyetler",
    text: "Üyelerin profil, ilan ve mesajlar hakkındaki şikâyetleri. Bir gün içinde karar verin.",
    back: "Yönetim",
    denied: "Bu sayfa BlueDeck yöneticileri içindir",
    show: "Gösterilecek liste",
    open: "Açık",
    closed: "Kapanan",
    noneOpen: "Açık şikâyet yok",
    noneOpenText: "Biri şikâyet gönderdiğinde burada görünür.",
    noneClosed: "Henüz karar verilmedi",
    more: `En yeni ${adminReportListSize} şikâyet gösteriliyor.`,
    noName: "Ad yok",
    lifted: "Geri alındı",
  },
} as const;

const icons: Record<SubjectKind, LucideIcon> = {
  crew: IdCard,
  job: BriefcaseBusiness,
  application: ClipboardCheck,
  conversation: MessageCircle,
  invitation: MailQuestion,
  team: UsersRound,
  captain: UserRound,
  crew_member: UserRound,
};

const outcomes: Record<
  ReportOutcome,
  { tone: Tone } & Record<Language, string>
> = {
  no_problem: { tone: "neutral", en: "No problem", tr: "Sorun yok" },
  content_removed: { tone: "warning", en: "Removed", tr: "Kaldırıldı" },
  account_suspended: {
    tone: "danger",
    en: "Account suspended",
    tr: "Hesap askıda",
  },
};

export function AdminReportsPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const [status, setStatus] = useState<"open" | "closed">("open");
  const { data, error, reload } = useMemberData<AdminReportList>(
    `/api/admin/reports?status=${status}`,
    { refreshSeconds: 60 },
  );
  const [openId, setOpenId] = useState("");
  const open = data?.reports.find((report) => report.id === openId);

  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/admin", label: c.back }}
      />
      {error?.status === 403 ? (
        <EmptyState icon={LockKeyhole} title={c.denied} />
      ) : (
        <Stack>
          <Segments
            label={c.show}
            value={status}
            onChange={setStatus}
            options={[
              { value: "open", label: c.open },
              { value: "closed", label: c.closed },
            ]}
          />
          {!data ? (
            error ? (
              <ErrorState onRetry={() => void reload()} />
            ) : (
              <Loading />
            )
          ) : data.reports.length ? (
            <Card>
              <Rows>
                {data.reports.map((report) => (
                  <ReportRow
                    key={report.id}
                    report={report}
                    language={language}
                    onOpen={() => setOpenId(report.id)}
                  />
                ))}
              </Rows>
            </Card>
          ) : (
            <EmptyState
              icon={Flag}
              title={status === "open" ? c.noneOpen : c.noneClosed}
            >
              {status === "open" ? c.noneOpenText : null}
            </EmptyState>
          )}
          {data?.more ? <p>{c.more}</p> : null}
        </Stack>
      )}
      {open ? (
        <ReportDecisionDialog
          key={open.id}
          report={open}
          onClose={() => setOpenId("")}
        />
      ) : null}
    </Page>
  );
}

function ReportRow({
  report,
  language,
  onOpen,
}: {
  report: AdminReport;
  language: Language;
  onOpen: () => void;
}) {
  const c = copy[language];
  const outcome = report.outcome ? outcomes[report.outcome] : null;
  return (
    <Row
      icon={icons[report.kind]}
      tone={report.status === "open" ? "warning" : "neutral"}
      title={reportReasonLabel(report.reason, language)}
      detail={[
        reportSubjectLabel(report.kind, language),
        report.person.name || c.noName,
        formatMoment(report.createdAt, language),
      ].join(" · ")}
      trailing={
        report.liftedAt ? (
          <Pill>{c.lifted}</Pill>
        ) : outcome ? (
          <Pill tone={outcome.tone}>{outcome[language]}</Pill>
        ) : null
      }
      onClick={onOpen}
    />
  );
}
