/** What two people write about: a job post or a yacht. */
export type ConversationOccasion =
  | {
      kind: "job";
      id: string;
      title: string;
      number: string;
      /** Only for the employer, while there is an application. */
      applicationId: string | null;
    }
  | { kind: "yacht"; id: string; name: string; own: boolean };

export type ConversationEntry = {
  id: string;
  /** Empty when the other person has no name on BlueDeck. */
  name: string;
  about: ConversationOccasion | null;
  /** The beginning of the last message. */
  text: string;
  mine: boolean;
  at: string;
  unread: number;
};

export type ConversationList = {
  conversations: ConversationEntry[];
  more: boolean;
};

export type Message = {
  id: number;
  mine: boolean;
  text: string;
  at: string;
  /** The key an own message was sent with. */
  key?: string | null;
};

export type Conversation = {
  name: string;
  about: ConversationOccasion | null;
  /** "blocked" by this member, or "unavailable" for a reason not told. */
  state: "open" | "blocked" | "unavailable";
  blockId: string | null;
  /** Oldest first. */
  messages: Message[];
  /** True when there are older ones. */
  more: boolean;
};

export function conversationAddress(id: string) {
  return `/api/messages/${encodeURIComponent(id)}`;
}

/** The part of a conversation that is on the screen. */
export type ShownMessages = Pick<Conversation, "messages" | "more">;

/**
 * Puts the newest messages below the older ones that were already loaded.
 * After a longer break there can be a gap between the two; then the older ones
 * go, and are loaded again when somebody asks for them.
 */
export function withNewest(
  shown: ShownMessages,
  newest: ShownMessages,
): ShownMessages {
  const first = newest.messages[0]?.id;
  const last = shown.messages.at(-1)?.id;
  if (!newest.more || !first || !last || last < first) {
    return { messages: newest.messages, more: newest.more };
  }
  const older = shown.messages.filter((message) => message.id < first);
  return older.length
    ? { messages: [...older, ...newest.messages], more: shown.more }
    : { messages: newest.messages, more: newest.more };
}

/** Puts one more page above the messages it ends before. */
export function withOlder(
  shown: ShownMessages,
  older: ShownMessages,
): ShownMessages {
  const first = shown.messages[0]?.id ?? Infinity;
  return {
    messages: [
      ...older.messages.filter((message) => message.id < first),
      ...shown.messages,
    ],
    more: older.more,
  };
}

/** Adds a message that has just been sent, once. */
export function withSent(
  conversation: Conversation,
  message: Message,
): Conversation {
  return conversation.messages.some(({ id }) => id === message.id)
    ? conversation
    : { ...conversation, messages: [...conversation.messages, message] };
}

export const messageLimit = 2_000;
export const conversationListStep = 30;
export const conversationListLimit = 499;
