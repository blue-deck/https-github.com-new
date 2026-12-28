"use client";

import { MessagesSquare } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import {
  Card,
  CardFooter,
  initialsOf,
  Pill,
  Row,
  Rows,
} from "../../components/ui/Card";
import { Page, PageHeader } from "../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import { formatNearDay, formatTime } from "../../lib/dates";
import { failureText } from "../../lib/failureText";
import type { Language } from "../../lib/languages";
import { useMemberData } from "../../lib/memberApi";
import {
  conversationListLimit,
  conversationListStep,
  type ConversationEntry,
  type ConversationList,
} from "../../lib/messages";
import { occasionLabel, partnerName } from "./labels";
import styles from "./messages.module.css";
import { useOutgoingMessages } from "./outbox";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "Messages",
    emptyTitle: "No messages yet",
    emptyText:
      "When you write with somebody about an application, an invitation or a yacht, you find it here.",
    you: "You",
    unsent: "Not sent",
    news: (count: number) => `${count} new`,
    more: "Show more",
  },
  tr: {
    dashboard: "Panel",
    title: "Mesajlar",
    emptyTitle: "Henüz mesajınız yok",
    emptyText:
      "Bir başvuru, davet veya yat hakkında yazıştığınız kişiler burada görünür.",
    you: "Siz",
    unsent: "Gönderilmedi",
    news: (count: number) => `${count} yeni`,
    more: "Daha fazla göster",
  },
} as const;

/** Everybody a member writes with, the latest message first. */
export function Messages() {
  const { language } = useLanguage();
  const c = copy[language];
  const [size, setSize] = useState(conversationListStep);
  const { data, error, reload } = useMemberData<ConversationList>(
    `/api/messages?show=${size}`,
    { refreshSeconds: 20 },
  );
  // The list stays in place while a longer one is on its way.
  const [list, setList] = useState(data);
  if (data && data !== list) setList(data);

  return (
    <Page width="narrow" busy={!list && !error}>
      <PageHeader
        title={c.title}
        back={{ href: "/dashboard", label: c.dashboard }}
      />
      {!list ? (
        error ? (
          <ErrorState
            message={failureText(error, language)}
            onRetry={() => void reload()}
          />
        ) : (
          <Loading />
        )
      ) : list.conversations.length ? (
        <Card>
          <Rows>
            {list.conversations.map((entry) => (
              <ConversationRow
                key={entry.id}
                entry={entry}
                language={language}
              />
            ))}
          </Rows>
          {list.more && size < conversationListLimit ? (
            <CardFooter>
              <Button
                tone="quiet"
                wide
                pending={data !== list}
                onClick={() => setSize(size + conversationListStep)}
              >
                {c.more}
              </Button>
            </CardFooter>
          ) : null}
        </Card>
      ) : (
        <EmptyState icon={MessagesSquare} title={c.emptyTitle}>
          {c.emptyText}
        </EmptyState>
      )}
    </Page>
  );
}

function ConversationRow({
  entry,
  language,
}: {
  entry: ConversationEntry;
  language: Language;
}) {
  const c = copy[language];
  const name = partnerName(entry.name, language);
  const today = formatNearDay(new Date().toISOString(), language);
  const day = formatNearDay(entry.at, language);
  const unsent = useOutgoingMessages(entry.id).find(({ problem }) => problem);
  return (
    <Row
      href={`/messages/${entry.id}`}
      initials={initialsOf(name)}
      title={name}
      detail={
        <>
          <span
            className={styles.entryText}
            data-unread={entry.unread > 0 || undefined}
          >
            {unsent ? (
              <>
                <strong>{c.unsent}:</strong> {unsent.text}
              </>
            ) : (
              <>
                {entry.mine ? `${c.you}: ` : ""}
                {entry.text}
              </>
            )}
          </span>
          {entry.about ? (
            <span className={styles.entryAbout}>
              {occasionLabel(entry.about, language)}
            </span>
          ) : null}
        </>
      }
      trailing={
        <span className={styles.entryEnd}>
          <time dateTime={entry.at}>
            {day === today ? formatTime(entry.at, language) : day}
          </time>
          {entry.unread ? (
            <Pill tone="info">{c.news(entry.unread)}</Pill>
          ) : null}
        </span>
      }
    />
  );
}
