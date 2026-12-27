"use client";

import { useSyncExternalStore } from "react";
import {
  changeMemberData,
  memberApi,
  memberApiMessage,
  refreshMemberData,
  wasRefused,
} from "../lib/memberApi";
import {
  conversationAddress,
  withSent,
  type Conversation,
  type Message,
} from "../lib/messages";

/** A message that has not arrived yet. */
export type OutgoingMessage = {
  /** Sent again with the same key it never becomes a second message. */
  key: string;
  text: string;
  /** Why it did not arrive; empty while it is on its way. */
  problem: string;
  /** BlueDeck said no: trying again would not help. */
  refused: boolean;
};

// Kept outside the page, so nothing is lost while a member looks elsewhere.
const nothing: readonly OutgoingMessage[] = [];
const waiting = new Map<string, readonly OutgoingMessage[]>();
const queues = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function write(
  conversationId: string,
  change: (messages: readonly OutgoingMessage[]) => readonly OutgoingMessage[],
) {
  waiting.set(conversationId, change(waiting.get(conversationId) || nothing));
  for (const listener of listeners) listener();
}

/** One after the other: messages arrive in the order they were written. */
function deliver(conversationId: string, message: OutgoingMessage) {
  const previous = queues.get(conversationId) || Promise.resolve();
  queues.set(
    conversationId,
    previous.then(() => attempt(conversationId, message)),
  );
}

async function attempt(conversationId: string, { key, text }: OutgoingMessage) {
  const address = conversationAddress(conversationId);
  try {
    const { message } = await memberApi<{ message: Message }>(address, {
      method: "POST",
      body: { text, key },
    });
    changeMemberData<Conversation>(address, (conversation) =>
      withSent(conversation, message),
    );
    write(conversationId, (all) => all.filter((entry) => entry.key !== key));
    refreshMemberData("/api/messages?");
  } catch (error) {
    // Whoever writes too fast only has to wait a moment.
    const refused = wasRefused(error) && error.status !== 429;
    write(conversationId, (all) =>
      all.map((entry) =>
        entry.key === key
          ? { ...entry, problem: memberApiMessage(error), refused }
          : entry,
      ),
    );
    // The other person may have closed the conversation in the meantime.
    if (refused) refreshMemberData(address);
  }
}

export function sendMessage(conversationId: string, text: string) {
  const message: OutgoingMessage = {
    key: crypto.randomUUID(),
    text,
    problem: "",
    refused: false,
  };
  write(conversationId, (all) => [...all, message]);
  deliver(conversationId, message);
}

export function sendAgain(conversationId: string, message: OutgoingMessage) {
  const next = { ...message, problem: "", refused: false };
  write(conversationId, (all) =>
    all.map((entry) => (entry.key === message.key ? next : entry)),
  );
  deliver(conversationId, next);
}

export function takeBack(conversationId: string, message: OutgoingMessage) {
  write(conversationId, (all) =>
    all.filter((entry) => entry.key !== message.key),
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useOutgoingMessages(conversationId: string) {
  return useSyncExternalStore(
    subscribe,
    () => waiting.get(conversationId) || nothing,
    () => nothing,
  );
}

const drafts = new Map<string, string>();

/** What somebody was about to write when leaving the conversation. */
export function draftOf(conversationId: string) {
  return drafts.get(conversationId) || "";
}

export function keepDraft(conversationId: string, text: string) {
  if (text) drafts.set(conversationId, text);
  else drafts.delete(conversationId);
}
