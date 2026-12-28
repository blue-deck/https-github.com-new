"use client";

import {
  CircleCheck,
  LockKeyhole,
  MonitorSmartphone,
  Server,
} from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Card, Pill, Row, Rows } from "../../../components/ui/Card";
import { Page, PageHeader } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { formatMoment } from "../../../lib/dates";
import { useMemberData } from "../../../lib/memberApi";
import type { SiteError } from "../../../lib/siteErrors";
import { SiteErrorDialog } from "./SiteErrorDialog";

const copy = {
  en: {
    title: "Site errors",
    text: "When a page or a step breaks, it appears here. It never says who met it. Entries are deleted after 30 days.",
    back: "Administration",
    denied: "This page is for BlueDeck administrators",
    none: "Nothing is broken",
    noneText: "No errors were recorded within the last 30 days.",
    times: (count: number) => `${count} times`,
  },
  tr: {
    title: "Site hataları",
    text: "Bir sayfa veya işlem bozulduğunda burada görünür. Kimin başına geldiği yazılmaz. Kayıtlar 30 gün sonra silinir.",
    back: "Yönetim",
    denied: "Bu sayfa BlueDeck yöneticileri içindir",
    none: "Bozuk bir şey yok",
    noneText: "Son 30 günde kaydedilen hata yok.",
    times: (count: number) => `${count} kez`,
  },
} as const;

export function SiteErrorsPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ errors: SiteError[] }>(
    "/api/admin/site-errors",
    { refreshSeconds: 60 },
  );
  const [openId, setOpenId] = useState("");
  const open = data?.errors.find(({ id }) => id === openId);

  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/admin", label: c.back }}
      />
      {error?.status === 403 ? (
        <EmptyState icon={LockKeyhole} title={c.denied} />
      ) : !data ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading />
        )
      ) : data.errors.length ? (
        <Card>
          <Rows>
            {data.errors.map((fault) => (
              <Row
                key={fault.id}
                icon={fault.side === "server" ? Server : MonitorSmartphone}
                title={fault.message}
                detail={`${fault.place} · ${formatMoment(fault.lastAt, language)}`}
                trailing={
                  fault.times > 1 ? <Pill>{c.times(fault.times)}</Pill> : null
                }
                onClick={() => setOpenId(fault.id)}
              />
            ))}
          </Rows>
        </Card>
      ) : (
        <EmptyState icon={CircleCheck} title={c.none}>
          {c.noneText}
        </EmptyState>
      )}
      {open ? (
        <SiteErrorDialog
          key={open.id}
          fault={open}
          onClose={() => setOpenId("")}
        />
      ) : null}
    </Page>
  );
}
