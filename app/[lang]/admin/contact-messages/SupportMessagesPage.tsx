"use client";

import { Archive, ArchiveRestore, Mail, MailOpen, Reply } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button, ExternalButton } from "../../../components/ui/Button";
import {
  Card,
  Facts,
  Pill,
  Row,
  Rows,
  WrittenText,
} from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { Segments } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { CONTACT_TOPIC_LABELS } from "../../../lib/contactForm";
import { formatMoment } from "../../../lib/dates";
import { notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import type { Language } from "../../../lib/languages";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
  useMemberData,
} from "../../../lib/memberApi";
import {
  supportMessagesAddress,
  supportMessageStep,
  type SupportMessage,
  type SupportMessageAction,
  type SupportMessageList,
} from "../../../lib/supportMessages";
import { AdministratorsOnly } from "../AdministratorsOnly";

const copy = {
  en: {
    title: "Support messages",
    text: "What people write on the support page. You answer by e-mail.",
    back: "Administration",
    show: "Show",
    inbox: "Inbox",
    archive: "Archive",
    fresh: "New",
    none: "No messages",
    noneText: "When somebody writes to support, it appears here.",
    noneArchived: "The archive is empty",
    more: "Older messages",
    email: "E-mail",
    move: "Archive",
    moveBack: "Move to inbox",
    moved: "The message is in the archive.",
    movedBack: "The message is back in the inbox.",
    answer: "Reply",
  },
  tr: {
    title: "Destek mesajları",
    text: "Destek sayfasından yazılanlar. E-postayla yanıt verirsiniz.",
    back: "Yönetim",
    show: "Gösterilecek liste",
    inbox: "Gelen",
    archive: "Arşiv",
    fresh: "Yeni",
    none: "Mesaj yok",
    noneText: "Biri desteğe yazdığında burada görünür.",
    noneArchived: "Arşiv boş",
    more: "Daha eski mesajlar",
    email: "E-posta",
    move: "Arşivle",
    moveBack: "Arşivden çıkar",
    moved: "Mesaj arşive taşındı.",
    movedBack: "Mesaj yeniden gelen kutusunda.",
    answer: "Yanıtla",
  },
} as const;

/** Whoever wrote reads it in the language they wrote from. */
const subjects: Record<Language, string> = {
  en: "Your message to BlueDeck",
  tr: "BlueDeck’e yazdığınız mesaj",
};

type Box = "inbox" | "archive";

export function SupportMessagesPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const [box, setBox] = useState<Box>("inbox");
  const [count, setCount] = useState(supportMessageStep);
  const { data, error, reload } = useMemberData<SupportMessageList>(
    `${supportMessagesAddress}?count=${count}${box === "archive" ? "&archived=1" : ""}`,
    { refreshSeconds: 60 },
  );
  // The messages stay in place while older ones are on their way.
  const [kept, setKept] = useState<{ box: Box; list: SupportMessageList }>();
  if (data && data !== kept?.list) setKept({ box, list: data });
  const list = kept?.box === box ? kept.list : undefined;
  const [openId, setOpenId] = useState("");
  const open = list?.messages.find(({ id }) => id === openId);

  function show(message: SupportMessage) {
    setOpenId(message.id);
    // Opening it is all it takes. If that fails, the next time counts.
    if (message.fresh) void change(message.id, "read").catch(() => {});
  }

  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/admin", label: c.back }}
      />
      {error?.status === 403 ? (
        <AdministratorsOnly />
      ) : (
        <Stack>
          <Segments
            label={c.show}
            value={box}
            onChange={(chosen) => {
              setBox(chosen);
              setCount(supportMessageStep);
            }}
            options={[
              { value: "inbox", label: c.inbox },
              { value: "archive", label: c.archive },
            ]}
          />
          {!list ? (
            error ? (
              <ErrorState onRetry={() => void reload()} />
            ) : (
              <Loading />
            )
          ) : list.messages.length ? (
            <Card>
              <Rows>
                {list.messages.map((message) => (
                  <Row
                    key={message.id}
                    icon={message.fresh ? Mail : MailOpen}
                    tone={message.fresh ? undefined : "neutral"}
                    title={message.name}
                    detail={about(message, language)}
                    trailing={
                      message.fresh ? <Pill tone="info">{c.fresh}</Pill> : null
                    }
                    onClick={() => show(message)}
                  />
                ))}
              </Rows>
            </Card>
          ) : (
            <EmptyState
              icon={box === "archive" ? Archive : Mail}
              title={box === "archive" ? c.noneArchived : c.none}
            >
              {box === "archive" ? null : c.noneText}
            </EmptyState>
          )}
          {list?.more ? (
            <Button
              tone="quiet"
              wide
              pending={!data && !error}
              onClick={() => setCount(count + supportMessageStep)}
            >
              {c.more}
            </Button>
          ) : null}
        </Stack>
      )}
      {open ? (
        <MessageDialog
          key={open.id}
          message={open}
          archived={box === "archive"}
          onClose={() => setOpenId("")}
        />
      ) : null}
    </Page>
  );
}

function MessageDialog({
  message,
  archived,
  onClose,
}: {
  message: SupportMessage;
  archived: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [moving, setMoving] = useState(false);
  const address = `mailto:${encodeURIComponent(message.email).replace("%40", "@")}`;
  const subject = encodeURIComponent(subjects[message.language]);

  async function move() {
    setMoving(true);
    try {
      await change(message.id, archived ? "restore" : "archive");
      notify.success(archived ? c.movedBack : c.moved);
      onClose();
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
      setMoving(false);
    }
  }

  return (
    <Dialog
      title={message.name}
      description={about(message, language)}
      busy={moving}
      onClose={onClose}
      footer={
        <>
          <Button
            icon={archived ? ArchiveRestore : Archive}
            pending={moving}
            onClick={() => void move()}
          >
            {archived ? c.moveBack : c.move}
          </Button>
          <ExternalButton
            tone="primary"
            icon={Reply}
            target={undefined}
            href={`${address}?subject=${subject}`}
          >
            {c.answer}
          </ExternalButton>
        </>
      }
    >
      <Stack>
        <WrittenText>{message.text}</WrittenText>
        <Facts
          items={[
            {
              label: c.email,
              value: <a href={address}>{message.email}</a>,
            },
          ]}
        />
      </Stack>
    </Dialog>
  );
}

function about(message: SupportMessage, language: Language) {
  return [
    CONTACT_TOPIC_LABELS[language][message.topic],
    formatMoment(message.sentAt, language),
  ].join(" · ");
}

async function change(id: string, action: SupportMessageAction) {
  await memberApi(`${supportMessagesAddress}/${id}`, {
    method: "PATCH",
    body: { action },
  });
  refreshMemberData(supportMessagesAddress, "/api/admin/overview");
}
