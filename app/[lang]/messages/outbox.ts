"use client";

import { useSyncExternalStore } from "react";
import {
  changeMemberData,
  connectionProblem,
  memberApi,
  memberApiMessage,
  refreshMemberData,
  wasRefused,
} from "../../lib/memberApi";
import {
  conversationAddress,
  withSent,
  type Conversation,
  type Message,
} from "../../lib/messages";
import { signedInUser } from "../../lib/signedInUser";
import { keepUnsent, keptUnsent, watchUnsent } from "./unsent";

/** A message that has not arrived yet. */
export type OutgoingMessage = {
  /** Sent again with the same key it never becomes a second message. */
  key: string;
  text: string;
  /** When it was written. */
  at: number;
  /** Why it did not arrive; empty while it waits or is on its way. */
  problem: string;
  /** BlueDeck said no: trying again would not help. */
  refused: boolean;
};

// Kept outside the page, so nothing is lost while a member looks elsewhere. On
// their own device it also outlasts the visit.
const nothing: readonly OutgoingMessage[] = [];
const waiting = new Map<string, readonly OutgoingMessage[]>();
const drafts = new Map<string, string>();
const sending = new Set<string>();
const listeners = new Set<() => void>();

const draftName = "draft";
/** Whose texts these are; null until somebody has asked. */
let owner: string | null = null;

/** Brings back what this member had written on this device before. */
function remember() {
  if (typeof window === "undefined" || owner === signedInUser()) return;
  if (owner === null) {
    watchUnsent(() => {
      readKept();
      tell();
    });
  }
  owner = signedInUser();
  readKept();
}

function readKept() {
  waiting.clear();
  drafts.clear();
  for (const { conversationId, name, text } of keptUnsent(owner || "")) {
    const message = name === draftName ? null : readMessage(text);
    if (name === draftName) drafts.set(conversationId, text);
    if (!message) continue;
    const all = [...outgoing(conversationId), message];
    waiting.set(
      conversationId,
      all.sort((one, other) => one.at - other.at),
    );
  }
}

function readMessage(kept: string): OutgoingMessage | null {
  try {
    const message = JSON.parse(kept) as OutgoingMessage;
    // One that was on its way so long ago did not get through.
    return message.problem || isRecent(message)
      ? message
      : { ...message, problem: connectionProblem };
  } catch {
    return null;
  }
}

const aDay = 24 * 60 * 60 * 1_000;

function isRecent({ at }: OutgoingMessage) {
  return Date.now() - at < aDay;
}

function outgoing(conversationId: string) {
  return waiting.get(conversationId) || nothing;
}

function tell() {
  for (const listener of listeners) listener();
}

function write(
  conversationId: string,
  change: (messages: readonly OutgoingMessage[]) => readonly OutgoingMessage[],
) {
  remember();
  const before = outgoing(conversationId);
  const after = change(before);
  waiting.set(conversationId, after);
  const left = new Set(after.map(({ key }) => key));
  for (const { key } of before) {
    if (!left.has(key)) keep(conversationId, key, "");
  }
  for (const message of after) {
    if (before.includes(message)) continue;
    keep(conversationId, message.key, JSON.stringify(message));
  }
  tell();
}

function keep(conversationId: string, name: string, text: string) {
  keepUnsent(owner || "", { conversationId, name, text });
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
      const next = outgoing(conversationId).find((message) => !message.refused);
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
  const key = crypto.randomUUID();
  const message = { key, text, at: Date.now(), problem: "", refused: false };
  write(conversationId, (all) => [...all, message]);
  sendAgain(conversationId);
}

/** Tries everything that has not arrived, the oldest first. */
export function sendAgain(conversationId: string) {
  write(conversationId, (all) =>
    all.map((entry) => (entry.refused ? entry : { ...entry, problem: "" })),
  );
  void sendWaiting(conversationId);
}

/**
 * Sends what could not get through, as soon as there is a connection. After a
 * day somebody may not want to say it any more, so that is up to them.
 */
export function resumeSending() {
  remember();
  for (const [conversationId, all] of waiting) {
    const waits = all.filter(({ refused }) => !refused);
    if (waits.length && waits.every(isRecent)) sendAgain(conversationId);
  }
}

/** Takes out what turned up in the conversation. */
export function noteArrived(conversationId: string, messages: Message[]) {
  remember();
  const all = outgoing(conversationId);
  if (!all.length) return;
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
    () => {
      remember();
      return outgoing(conversationId);
    },
    () => nothing,
  );
}

/** What somebody was about to write when leaving the conversation. */
export function draftOf(conversationId: string) {
  remember();
  return drafts.get(conversationId) || "";
}

export function keepDraft(conversationId: string, text: string) {
  remember();
  if (text) drafts.set(conversationId, text);
  else drafts.delete(conversationId);
  keep(conversationId, draftName, text);
}

/** For a conversation that the member has deleted. */
export function forgetUnsent(conversationId: string) {
  write(conversationId, () => nothing);
  keepDraft(conversationId, "");
}
