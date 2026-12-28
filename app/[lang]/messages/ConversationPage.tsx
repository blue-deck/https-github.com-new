"use client";

import { ChevronLeft, MessageCircleOff, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { BlockedNote } from "../../components/safety/BlockedNote";
import { SafetyMenu } from "../../components/safety/SafetyMenu";
import { ButtonLink } from "../../components/ui/Button";
import { initialsOf, Row } from "../../components/ui/Card";
import { Page } from "../../components/ui/Page";
import { EmptyState, ErrorState, Loading, Note } from "../../components/ui/State";
import { confirmAction, notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../../lib/memberApi";
import { conversationAddress, type Conversation } from "../../lib/messages";
import { unreadAddress } from "../../lib/notifications";
import { Composer } from "./Composer";
import { occasionAddress, occasionLabel, partnerName } from "./labels";
import { MessageList } from "./MessageList";
import styles from "./messages.module.css";
import {
  draftOf,
  forgetUnsent,
  keepDraft,
  sendAgain,
  sendMessage,
  takeBack,
} from "./outbox";
import { useConversation } from "./useConversation";

const copy = {
  en: {
    back: "Messages",
    remove: "Delete conversation",
    removeText: "It disappears for you only",
    removeTitle: "Delete this conversation?",
    removeMessage:
      "All messages disappear for you. The other person keeps their copy.",
    removeConfirm: "Delete",
    cancel: "Cancel",
    removed: "Conversation deleted.",
    goneTitle: "This conversation was not found",
    goneText: "It may belong to another account.",
    blocked: "You blocked this person. You cannot write to each other.",
    unavailable: "You cannot write to this person at the moment.",
  },
  tr: {
    back: "Mesajlar",
    remove: "Mesajlaşmayı sil",
    removeText: "Yalnızca sizde silinir",
    removeTitle: "Bu mesajlaşma silinsin mi?",
    removeMessage:
      "Bütün mesajlar sizde silinir. Karşınızdaki kişide kalmaya devam eder.",
    removeConfirm: "Sil",
    cancel: "Vazgeç",
    removed: "Mesajlaşma silindi.",
    goneTitle: "Bu mesajlaşma bulunamadı",
    goneText: "Başka bir hesaba ait olabilir.",
    blocked: "Bu kişiyi engellediniz. Birbirinize yazamazsınız.",
    unavailable: "Bu kişiye şu anda mesaj yazılamıyor.",
  },
} as const;

export function ConversationPage({ id }: { id: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { conversation, error, reload, messages, outgoing, ...list } =
    useConversation(id);
  const [text, setText] = useState(() => draftOf(id));
  const received = messages.findLast((message) => !message.mine)?.id || 0;
  useReadUpTo(id, received);

  function write(next: string) {
    setText(next);
    keepDraft(id, next);
  }

  if (!conversation || error?.status === 404) {
    return (
      <Page width="narrow" busy={!error}>
        {!error ? (
          <Loading rows={5} />
        ) : error.status === 404 ? (
          <EmptyState
            icon={MessageCircleOff}
            level={1}
            title={c.goneTitle}
            action={
              <ButtonLink tone="primary" href="/messages">
                {c.back}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : (
          <ErrorState
            message={translatePhrase(memberApiMessage(error), language)}
            onRetry={() => void reload()}
          />
        )}
      </Page>
    );
  }

  const name = partnerName(conversation.name, language);
  return (
    <main className={`bd-app-page ${styles.page}`} data-i18n-ignore>
      <div className={styles.conversation}>
        <Header id={id} name={name} conversation={conversation} />
        <MessageList
          name={name}
          messages={messages}
          outgoing={outgoing}
          more={list.more}
          older={list.older}
          onLoadOlder={() => void list.loadOlder()}
          onSendAgain={() => sendAgain(id)}
          onEdit={(message) => {
            takeBack(id, message);
            write([message.text, text].filter(Boolean).join("\n"));
          }}
        />
        {conversation.state === "open" ? (
          <Composer
            text={text}
            onChange={write}
            onSend={() => {
              sendMessage(id, text.trim());
              write("");
            }}
          />
        ) : (
          <div className={styles.closed} data-bottom-bar>
            {conversation.state === "blocked" && conversation.blockId ? (
              <BlockedNote blockId={conversation.blockId}>
                {c.blocked}
              </BlockedNote>
            ) : (
              <Note tone="neutral">{c.unavailable}</Note>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

/** Tells BlueDeck what has been seen, once the window is really looked at. */
function useReadUpTo(id: string, messageId: number) {
  const told = useRef(0);
  useEffect(() => {
    if (!messageId) return;
    const tell = () => {
      if (document.visibilityState !== "visible") return;
      if (told.current >= messageId) return;
      told.current = messageId;
      memberApi(conversationAddress(id), {
        method: "PATCH",
        body: { readUpTo: messageId },
      })
        .then(() => refreshMemberData("/api/messages?", unreadAddress))
        .catch(() => {
          // The next message, or the next visit, tries again.
          told.current = 0;
        });
    };
    tell();
    document.addEventListener("visibilitychange", tell);
    return () => document.removeEventListener("visibilitychange", tell);
  }, [id, messageId]);
}

function Header({
  id,
  name,
  conversation,
}: {
  id: string;
  name: string;
  conversation: Conversation;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const router = useRouter();
  const { about, blockId } = conversation;
  const address = occasionAddress(about);

  async function remove() {
    const confirmed = await confirmAction({
      title: c.removeTitle,
      message: c.removeMessage,
      confirmLabel: c.removeConfirm,
      cancelLabel: c.cancel,
    });
    if (!confirmed) return;
    try {
      await memberApi(conversationAddress(id), { method: "DELETE" });
      forgetUnsent(id);
      notify.success(c.removed);
      router.replace("/messages");
      refreshMemberData("/api/messages");
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
    }
  }

  return (
    <header className={styles.header}>
      <Link href="/messages" className={styles.back} aria-label={c.back}>
        <ChevronLeft aria-hidden />
      </Link>
      <span className={styles.face} aria-hidden>
        {initialsOf(name)}
      </span>
      <div className={styles.about}>
        <h1>{name}</h1>
        {about ? (
          address ? (
            <Link href={address}>{occasionLabel(about, language)}</Link>
          ) : (
            <p>{occasionLabel(about, language)}</p>
          )
        ) : null}
      </div>
      <SafetyMenu
        subject={{ kind: "conversation", id }}
        title={name}
        blockId={blockId || ""}
      >
        {(close) => (
          <Row
            icon={Trash2}
            tone="danger"
            title={c.remove}
            detail={c.removeText}
            onClick={() => {
              close();
              void remove();
            }}
          />
        )}
      </SafetyMenu>
    </header>
  );
}
