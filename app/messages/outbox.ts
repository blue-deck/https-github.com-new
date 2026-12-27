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
  /** Why it did not arrive; empty while it waits or is on its way. */
  problem: string;
  /** BlueDeck said no: trying again would not help. */
  refused: boolean;
};

// Kept outside the page, so nothing is lost while a member looks elsewhere.
const nothing: readonly OutgoingMessage[] = [];
const waiting = new Map<string, readonly OutgoingMessage[]>();
const sending = new Set<string>();
const listeners = new Set<() => void>();

function write(
  conversationId: string,
  change: (messages: readonly OutgoingMessage[]) => readonly OutgoingMessage[],
) {
  waiting.set(conversationId, change(waiting.get(conversationId) || nothing));
  for (const listener of listeners) listener();
}

/**
 * One after the other: messages arrive in the order they were written. One
 * that does not get through holds up those behind it.
 */
async function sendWaiting(conversationId: string) {
  if (sending.has(conversationId)) return;
  sending.add(conversationId);
  try {
    for (;;) {
      const next = (waiting.get(conversationId) || nothing).find(
        (message) => !message.refused,
      );
      if (!next || next.problem) return;
      await attempt(conversationId, next);
    }
  } finally {
    sending.delete(conversationId);
  }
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
    const problem = memberApiMessage(error);
    // Whoever writes too fast only has to wait a moment.
    const refused = wasRefused(error) && error.status !== 429;
    write(conversationId, (all) =>
      all.map((entry) => {
        if (entry.key === key) return { ...entry, problem, refused };
        return refused || entry.refused ? entry : { ...entry, problem };
      }),
    );
    // The message may have arrived although the answer got lost, or the other
    // person has closed the conversation in the meantime.
    refreshMemberData(address);
  }
}

export function sendMessage(conversationId: string, text: string) {
  write(conversationId, (all) => [
    ...all,
    { key: crypto.randomUUID(), text, problem: "", refused: false },
  ]);
  sendAgain(conversationId);
}

/** Tries everything that has not arrived, the oldest first. */
export function sendAgain(conversationId: string) {
  write(conversationId, (all) =>
    all.map((entry) => (entry.refused ? entry : { ...entry, problem: "" })),
  );
  void sendWaiting(conversationId);
}

/** Takes out what turned up in the conversation. */
export function noteArrived(conversationId: string, messages: Message[]) {
  const all = waiting.get(conversationId);
  if (!all?.length) return;
  const keys = new Set(messages.map((message) => message.key));
  if (!all.some((entry) => keys.has(entry.key))) return;
  write(conversationId, () => all.filter((entry) => !keys.has(entry.key)));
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
