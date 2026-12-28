"use client";

import { LockKeyhole, Ship } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Card, Facts, Pill, Row, Rows } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import {
  Field,
  Fields,
  FormError,
  SearchInput,
} from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import {
  adminYachtListSize,
  pauseReasonLimit,
  type AdminYacht,
  type AdminYachtList,
} from "../../../lib/adminYachts";
import { formatDay } from "../../../lib/dates";
import { notify } from "../../../lib/feedback";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
  useMemberData,
} from "../../../lib/memberApi";

const copy = {
  en: {
    title: "Yachts",
    text: "Every captain can invite crew right away. Pause the invitations of a captain when something is wrong.",
    back: "Administration",
    denied: "This page is for BlueDeck administrators",
    search: "Yacht, captain or e-mail",
    none: "No yacht found",
    more: `These are the first ${adminYachtListSize} yachts. Use the search to find the others.`,
    paused: "Paused",
    crew: (count: number) => `${count} crew`,
    captain: "Captain",
    email: "E-mail",
    model: "Model",
    added: "Added",
    onBoard: "Crew on board",
    pausedSince: "Paused since",
    reason: "Reason",
    reasonHint: "Only administrators see this.",
    reasonMissing: "Write a short reason.",
    pauseText:
      "This captain can then invite nobody on any yacht and cannot delete a yacht. Waiting invitations are cancelled. The crew, checklists and documents keep working.",
    pause: "Pause invitations",
    resume: "Allow invitations again",
    pausedDone: "Invitations paused.",
    resumedDone: "The captain can invite crew again.",
    notChanged:
      "This account cannot invite crew, so there is nothing to pause.",
    failed: "This could not be saved. Please try again.",
  },
  tr: {
    title: "Yatlar",
    text: "Her kaptan hemen mürettebat davet edebilir. Bir sorun olursa kaptanın davetlerini buradan durdurun.",
    back: "Yönetim",
    denied: "Bu sayfa BlueDeck yöneticileri içindir",
    search: "Yat, kaptan veya e-posta",
    none: "Yat bulunamadı",
    more: `İlk ${adminYachtListSize} yat gösteriliyor. Diğerleri için aramayı kullanın.`,
    paused: "Durduruldu",
    crew: (count: number) => `${count} kişi`,
    captain: "Kaptan",
    email: "E-posta",
    model: "Model",
    added: "Eklendi",
    onBoard: "Yattaki ekip",
    pausedSince: "Durdurulduğu gün",
    reason: "Neden",
    reasonHint: "Bunu yalnızca yöneticiler görür.",
    reasonMissing: "Kısa bir neden yazın.",
    pauseText:
      "Durdurursanız bu kaptan hiçbir yatı için davet gönderemez ve yatlarını silemez. Bekleyen davetleri iptal olur. Ekibi, kontrol listeleri ve belgeleri çalışmaya devam eder.",
    pause: "Davetleri durdur",
    resume: "Davetlere yeniden izin ver",
    pausedDone: "Davetler durduruldu.",
    resumedDone: "Kaptan yeniden davet gönderebilir.",
    notChanged: "Bu hesap zaten davet gönderemiyor, durdurulacak bir şey yok.",
    failed: "Kaydedilemedi. Lütfen tekrar deneyin.",
  },
} as const;

const address = "/api/admin/yachts";

export function AdminYachtsPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const [search, setSearch] = useState("");
  const [searched, setSearched] = useState("");
  const { data, error, reload } = useMemberData<AdminYachtList>(
    `${address}?search=${encodeURIComponent(searched)}`,
  );
  // The last list stays in place while the next one is on its way.
  const [list, setList] = useState<AdminYachtList>();
  if (data && data !== list) setList(data);
  const [openId, setOpenId] = useState("");
  const open = list?.yachts.find((yacht) => yacht.id === openId);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearched(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/admin", label: c.back }}
      />
      {error?.status === 403 ? (
        <EmptyState icon={LockKeyhole} title={c.denied} />
      ) : error && !list ? (
        <ErrorState onRetry={() => void reload()} />
      ) : list ? (
        <Stack>
          <SearchInput label={c.search} value={search} onChange={setSearch} />
          <Card>
            {error && !data ? (
              <ErrorState onRetry={() => void reload()} />
            ) : list.yachts.length ? (
              <Rows>
                {list.yachts.map((yacht) => (
                  <Row
                    key={yacht.id}
                    icon={Ship}
                    tone={yacht.paused ? "warning" : undefined}
                    title={yacht.name}
                    detail={[
                      yacht.captainName || yacht.captainEmail,
                      c.crew(yacht.crewCount),
                    ].join(" · ")}
                    trailing={
                      yacht.paused ? (
                        <Pill tone="warning">{c.paused}</Pill>
                      ) : null
                    }
                    onClick={() => setOpenId(yacht.id)}
                  />
                ))}
              </Rows>
            ) : (
              <EmptyState icon={Ship} title={c.none} />
            )}
          </Card>
          {list.more ? <p>{c.more}</p> : null}
        </Stack>
      ) : (
        <Loading />
      )}
      {open ? (
        <YachtDialog key={open.id} yacht={open} onClose={() => setOpenId("")} />
      ) : null}
    </Page>
  );
}

function YachtDialog({
  yacht,
  onClose,
}: {
  yacht: AdminYacht;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const { paused } = yacht;

  async function save() {
    if (!paused && !reason.trim()) {
      setMissing(true);
      return;
    }
    setProblem("");
    setSaving(true);
    try {
      await memberApi(`${address}/${yacht.id}`, {
        method: "PATCH",
        body: { paused: !paused, reason },
      });
      refreshMemberData(address);
      notify.success(paused ? c.resumedDone : c.pausedDone);
      onClose();
    } catch (failure) {
      setProblem(
        failure instanceof MemberApiError && failure.code === "not_changed"
          ? c.notChanged
          : c.failed,
      );
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={yacht.name}
      busy={saving}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <Button
          type="submit"
          tone={paused ? "primary" : "danger"}
          pending={saving}
        >
          {paused ? c.resume : c.pause}
        </Button>
      }
    >
      <Fields>
        <Facts
          items={[
            { label: c.captain, value: yacht.captainName },
            {
              label: c.email,
              value: yacht.captainEmail ? (
                <a href={`mailto:${yacht.captainEmail}`}>
                  {yacht.captainEmail}
                </a>
              ) : null,
            },
            { label: c.model, value: yacht.model },
            { label: c.added, value: formatDay(yacht.createdAt, language) },
            { label: c.onBoard, value: c.crew(yacht.crewCount) },
            paused
              ? {
                  label: c.pausedSince,
                  value: formatDay(paused.since, language),
                }
              : null,
            paused ? { label: c.reason, value: paused.reason } : null,
          ]}
        />
        {paused ? null : (
          <>
            <p>{c.pauseText}</p>
            <Field
              label={c.reason}
              hint={c.reasonHint}
              error={missing && !reason.trim() ? c.reasonMissing : ""}
            >
              {(control) => (
                <textarea
                  {...control}
                  rows={2}
                  maxLength={pauseReasonLimit}
                  value={reason}
                  disabled={saving}
                  onChange={(event) => setReason(event.target.value)}
                />
              )}
            </Field>
          </>
        )}
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
