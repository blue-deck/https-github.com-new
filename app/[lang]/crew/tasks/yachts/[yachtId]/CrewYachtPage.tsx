"use client";

import { FileText, LogOut, Ship } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ExpiryPill } from "../../../../../components/ExpiryPill";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { MessageButton } from "../../../../../components/safety/MessageButton";
import { Button, ButtonLink } from "../../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardHint,
  Facts,
  Row,
  Rows,
} from "../../../../../components/ui/Card";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../../components/ui/Page";
import { Banner } from "../../../../../components/ui/Photo";
import {
  EmptyState,
  ErrorState,
  Loading,
} from "../../../../../components/ui/State";
import type { CrewYachtDetail } from "../../../../../lib/crewWorkspace";
import { formatDay } from "../../../../../lib/dates";
import { sortByExpiry } from "../../../../../lib/expiryAlerts";
import { confirmAction, notify } from "../../../../../lib/feedback";
import {
  memberApi,
  refreshMemberData,
  useMemberData,
} from "../../../../../lib/memberApi";
import { documentCategoryLabel } from "../../../../../lib/yachtDocuments";
import { departmentLabel, positionLabel } from "../../../../../lib/yachtLabels";

const copy = {
  en: {
    back: "My Deck",
    goneTitle: "You are not on this yacht",
    goneText: "You have left it, or the captain removed you from the crew.",
    toMyDeck: "Back to My Deck",
    captain: "Captain",
    position: "Your position",
    department: "Department",
    since: "On board since",
    documents: "Documents from your captain",
    noDocuments:
      "When your captain shares a document with the crew, you can open it here.",
    fileMissing: "This file cannot be opened. Please tell your captain.",
    write: "Write to the captain",
    leave: "Leave the yacht",
    leaveTitle: (yacht: string) => `Leave ${yacht}?`,
    leaveText:
      "You no longer see its checklists and documents, and the captain no longer sees your details. Download the PDFs you want to keep first. Only the captain can add you again.",
    leaveConfirm: "Leave",
    stay: "Stay",
    left: (yacht: string) => `You left ${yacht}.`,
    leaveFailed: "This did not work. Please try again.",
  },
  tr: {
    back: "Güvertem",
    goneTitle: "Bu yatta değilsiniz",
    goneText: "Yattan ayrıldınız ya da kaptan sizi ekipten çıkardı.",
    toMyDeck: "Güvertem’e dön",
    captain: "Kaptan",
    position: "Göreviniz",
    department: "Departman",
    since: "Yata katıldığınız gün",
    documents: "Kaptanınızın belgeleri",
    noDocuments:
      "Kaptanınız ekiple bir belge paylaştığında buradan açabilirsiniz.",
    fileMissing: "Bu dosya açılamıyor. Lütfen kaptanınıza bildirin.",
    write: "Kaptana yaz",
    leave: "Yattan ayrıl",
    leaveTitle: (yacht: string) =>
      `${yacht} yatından ayrılmak istiyor musunuz?`,
    leaveText:
      "Yatın listelerini ve belgelerini artık göremezsiniz, kaptan da sizin bilgilerinizi göremez. Saklamak istediğiniz PDF’leri önce indirin. Sizi yalnızca kaptan yeniden ekleyebilir.",
    leaveConfirm: "Ayrıl",
    stay: "Kal",
    left: (yacht: string) => `${yacht} yatından ayrıldınız.`,
    leaveFailed: "İşlem tamamlanamadı. Lütfen tekrar deneyin.",
  },
} as const;

const myDeck = "/crew/tasks";

export function CrewYachtPage() {
  const yachtId = String(useParams()?.yachtId || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const path = `/api/crew/yachts/${yachtId}`;
  const { data, error, reload } = useMemberData<{ yacht: CrewYachtDetail }>(
    path,
  );
  const [leaving, setLeaving] = useState(false);

  if (!data || error?.status === 404) {
    return (
      <Page width="narrow" busy={!error}>
        {!error ? (
          <Loading />
        ) : error.status === 404 ? (
          <EmptyState
            icon={Ship}
            level={1}
            title={c.goneTitle}
            action={
              <ButtonLink tone="primary" href={myDeck}>
                {c.toMyDeck}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : (
          <ErrorState onRetry={() => void reload()} />
        )}
      </Page>
    );
  }

  const { yacht } = data;

  async function leave() {
    const confirmed = await confirmAction({
      title: c.leaveTitle(yacht.name),
      message: c.leaveText,
      confirmLabel: c.leaveConfirm,
      cancelLabel: c.stay,
    });
    if (!confirmed) return;
    setLeaving(true);
    try {
      await memberApi(path, { method: "DELETE" });
      notify.success(c.left(yacht.name));
      router.replace(myDeck);
      refreshMemberData("/api/crew/workspace");
    } catch {
      notify.error(c.leaveFailed);
      setLeaving(false);
    }
  }

  return (
    <Page width="narrow">
      <PageHeader title={yacht.name} back={{ href: myDeck, label: c.back }} />
      <Stack>
        {yacht.photoUrl ? (
          <Banner link={yacht.photoUrl} alt={yacht.name} />
        ) : null}
        <Card>
          <CardBody>
            <Facts
              items={[
                { label: c.captain, value: yacht.captainName },
                {
                  label: c.position,
                  value: positionLabel(yacht.position, language),
                },
                {
                  label: c.department,
                  value: departmentLabel(yacht.department, language),
                },
                { label: c.since, value: formatDay(yacht.since, language) },
              ]}
            />
          </CardBody>
        </Card>
        <Card title={c.documents}>
          {yacht.documents.length ? (
            <Rows>
              {sortByExpiry(yacht.documents).map((document) => (
                <Row
                  key={document.id}
                  file={document.url}
                  icon={FileText}
                  title={document.title}
                  detail={
                    document.url
                      ? documentCategoryLabel(document.category, language)
                      : c.fileMissing
                  }
                  trailing={<ExpiryPill date={document.expiryDate} />}
                />
              ))}
            </Rows>
          ) : (
            <CardBody>
              <CardHint>{c.noDocuments}</CardHint>
            </CardBody>
          )}
        </Card>
        <ActionRow>
          <MessageButton subject={{ kind: "captain", id: yachtId }}>
            {c.write}
          </MessageButton>
          <Button
            tone="danger"
            icon={LogOut}
            pending={leaving}
            onClick={() => void leave()}
          >
            {c.leave}
          </Button>
        </ActionRow>
      </Stack>
    </Page>
  );
}
