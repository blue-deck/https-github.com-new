"use client";

import {
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Pencil,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button, TextButton } from "../../../components/ui/Button";
import { Card, Row, Rows } from "../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { Banner } from "../../../components/ui/Photo";
import { Loading } from "../../../components/ui/State";
import { localDay } from "../../../lib/checklists";
import {
  countryNameForLanguage,
  countryOptionFromCode,
} from "../../../lib/countries";
import { notify } from "../../../lib/feedback";
import { formatJobYachtType } from "../../../lib/jobPosts";
import { refreshMemberData, useMemberData } from "../../../lib/memberApi";
import { steadyLink } from "../../../lib/steadyLinks";
import type { YachtOverview } from "../../../lib/yachtOverview";
import { YachtForm } from "../YachtForm";
import { DeleteYachtDialog } from "./DeleteYachtDialog";
import { YachtProblem } from "./YachtProblem";
import styles from "./overview.module.css";

const copy = {
  en: {
    back: "My yachts",
    edit: "Edit details",
    attention: "Needs your attention",
    late: (n: number) =>
      n === 1 ? "1 checklist is late" : `${n} checklists are late`,
    finished: (n: number) =>
      n === 1
        ? "1 checklist was completed in the last 24 hours"
        : `${n} checklists were completed in the last 24 hours`,
    expired: (n: number) =>
      n === 1
        ? "1 yacht document has expired"
        : `${n} yacht documents have expired`,
    expiring: (n: number) =>
      n === 1
        ? "1 yacht document expires within 3 months"
        : `${n} yacht documents expire within 3 months`,
    crewExpired: (n: number) =>
      n === 1
        ? "1 crew member has an expired document"
        : `${n} crew members have an expired document`,
    crewExpiring: (n: number) =>
      n === 1
        ? "1 crew member has a document that expires within 3 months"
        : `${n} crew members have a document that expires within 3 months`,
    crew: "Crew",
    onBoard: (n: number) =>
      n === 0
        ? "Invite your crew by Crew ID or e-mail"
        : n === 1
          ? "1 person on board"
          : `${n} people on board`,
    waiting: (n: number) =>
      n === 1 ? "1 invitation waiting" : `${n} invitations waiting`,
    checklists: "Checklists",
    open: (n: number) =>
      n === 0 ? "Hand out tasks and see what is done" : `${n} open`,
    documents: "Documents",
    stored: (n: number) =>
      n === 0
        ? "Keep papers here and never miss an expiry date"
        : n === 1
          ? "1 document"
          : `${n} documents`,
    imo: "IMO crew list",
    imoHelp: "Filled in from your crew, ready to print",
    remove: "Delete yacht",
    saved: "Yacht details saved.",
    deleted: "Yacht deleted.",
  },
  tr: {
    back: "Yatlarım",
    edit: "Bilgileri düzenle",
    attention: "İlgilenmeniz gerekenler",
    late: (n: number) => `${n} kontrol listesi gecikti`,
    finished: (n: number) => `Son 24 saatte ${n} kontrol listesi tamamlandı`,
    expired: (n: number) => `${n} yat belgesinin süresi doldu`,
    expiring: (n: number) => `${n} yat belgesinin süresi 3 ay içinde doluyor`,
    crewExpired: (n: number) => `${n} kişinin belgesinin süresi doldu`,
    crewExpiring: (n: number) =>
      `${n} kişinin belgesinin süresi 3 ay içinde doluyor`,
    crew: "Mürettebat",
    onBoard: (n: number) =>
      n === 0
        ? "Ekibinizi Crew ID veya e-posta ile davet edin"
        : `Yatta ${n} kişi`,
    waiting: (n: number) => `${n} davet yanıt bekliyor`,
    checklists: "Kontrol listeleri",
    open: (n: number) =>
      n === 0 ? "Görev verin, neyin bittiğini görün" : `${n} açık liste`,
    documents: "Belgeler",
    stored: (n: number) =>
      n === 0
        ? "Belgeleri burada tutun, bitiş tarihini kaçırmayın"
        : `${n} belge`,
    imo: "IMO mürettebat listesi",
    imoHelp: "Ekibinizden doldurulur, çıktıya hazır",
    remove: "Yatı sil",
    saved: "Yat bilgileri kaydedildi.",
    deleted: "Yat silindi.",
  },
} as const;

export function YachtPage() {
  const yachtId = String(useParams()?.id || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, old, reload, change } = useMemberData<YachtOverview>(
    `/api/yachts/${yachtId}?today=${localDay()}`,
    { refreshSeconds: 60 },
  );
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!data) {
    return (
      <Page busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <Loading rows={4} />
        )}
      </Page>
    );
  }

  const { yacht, summary } = data;
  const base = `/yachts/${yachtId}`;
  const country = countryOptionFromCode(yacht.flag);
  const description = [
    yacht.yachtType ? formatJobYachtType(yacht.yachtType, language) : "",
    yacht.model || "",
    country
      ? `${country.flag} ${countryNameForLanguage(country, language)}`
      : yacht.flag || "",
  ]
    .filter(Boolean)
    .join(" · ");

  const attention: Array<{
    text: string;
    href: string;
    icon: LucideIcon;
    tone: "danger" | "warning" | "success";
  }> = [];
  if (summary.lateChecklists) {
    attention.push({
      text: c.late(summary.lateChecklists),
      href: `${base}/checklists`,
      icon: ClipboardCheck,
      tone: "danger",
    });
  }
  if (summary.expiredDocuments) {
    attention.push({
      text: c.expired(summary.expiredDocuments),
      href: `${base}/documents`,
      icon: FolderOpen,
      tone: "danger",
    });
  }
  if (summary.crewWithExpiredPapers) {
    attention.push({
      text: c.crewExpired(summary.crewWithExpiredPapers),
      href: `${base}/crew`,
      icon: Users,
      tone: "danger",
    });
  }
  if (summary.expiringDocuments) {
    attention.push({
      text: c.expiring(summary.expiringDocuments),
      href: `${base}/documents`,
      icon: FolderOpen,
      tone: "warning",
    });
  }
  if (summary.crewWithExpiringPapers) {
    attention.push({
      text: c.crewExpiring(summary.crewWithExpiringPapers),
      href: `${base}/crew`,
      icon: Users,
      tone: "warning",
    });
  }
  if (summary.finishedChecklists) {
    attention.push({
      text: c.finished(summary.finishedChecklists),
      href: `${base}/checklists?show=done`,
      icon: ClipboardCheck,
      tone: "success",
    });
  }

  return (
    <Page>
      <PageHeader
        title={yacht.name}
        description={description}
        back={{ href: "/yachts", label: c.back }}
        actions={
          <Button
            tone="quiet"
            icon={Pencil}
            // The form begins with these values and sends all of them back.
            disabled={old}
            onClick={() => setEditing(true)}
          >
            {c.edit}
          </Button>
        }
      />
      <Stack>
        {yacht.photoUrl ? (
          <Banner link={steadyLink(yacht.photoUrl)} alt={yacht.name} />
        ) : null}

        {attention.length ? (
          <Card title={c.attention}>
            <Rows>
              {attention.map((item) => (
                <Row
                  key={item.text}
                  href={item.href}
                  icon={item.icon}
                  tone={item.tone}
                  title={item.text}
                />
              ))}
            </Rows>
          </Card>
        ) : null}

        <nav className={styles.areas} aria-label={yacht.name}>
          <Area
            href={`${base}/crew`}
            icon={Users}
            title={c.crew}
            detail={[
              c.onBoard(summary.crew),
              summary.waitingInvitations
                ? c.waiting(summary.waitingInvitations)
                : "",
            ]}
          />
          <Area
            href={`${base}/checklists`}
            icon={ClipboardCheck}
            title={c.checklists}
            detail={[c.open(summary.openChecklists)]}
          />
          <Area
            href={`${base}/documents`}
            icon={FolderOpen}
            title={c.documents}
            detail={[c.stored(summary.documents)]}
          />
          <Area
            href={`${base}/imo-crew-list`}
            icon={FileText}
            title={c.imo}
            detail={[c.imoHelp]}
          />
        </nav>

        <div className={styles.footer}>
          <TextButton
            tone="danger"
            icon={Trash2}
            onClick={() => setDeleting(true)}
          >
            {c.remove}
          </TextButton>
        </div>
      </Stack>

      {editing ? (
        <YachtForm
          yacht={yacht}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            change((current) => ({ ...current, yacht: saved }));
            refreshMemberData("/api/yachts");
            notify.success(c.saved);
            setEditing(false);
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteYachtDialog
          yachtId={yachtId}
          name={yacht.name}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            refreshMemberData("/api/yachts");
            notify.success(c.deleted);
            router.replace("/yachts");
          }}
        />
      ) : null}
    </Page>
  );
}

function Area({
  href,
  icon: Icon,
  title,
  detail,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  detail: string[];
}) {
  return (
    <Link href={href} className={styles.area}>
      <span className={styles.areaIcon} aria-hidden>
        <Icon size={23} strokeWidth={1.7} />
      </span>
      <span className={styles.areaText}>
        <h2>{title}</h2>
        <p>{detail.filter(Boolean).join(" · ")}</p>
      </span>
      <ChevronRight size={20} aria-hidden />
    </Link>
  );
}
