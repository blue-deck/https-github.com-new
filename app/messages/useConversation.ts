"use client";

import { useState } from "react";
import { memberApi, useMemberData } from "../lib/memberApi";
import {
  conversationAddress,
  withNewest,
  withOlder,
  type Conversation,
  type ShownMessages,
} from "../lib/messages";
import { useOutgoingMessages } from "./outbox";

/** A conversation that keeps itself up to date and grows upwards on request. */
export function useConversation(id: string) {
  const address = conversationAddress(id);
  const outgoing = useOutgoingMessages(id);
  const sending = outgoing.some((message) => !message.problem);
  const { data, error, reload } = useMemberData<Conversation>(address, {
    // The answer to a message that is on its way brings the newest state.
    refreshSeconds: sending ? 0 : 5,
  });

  const [newest, setNewest] = useState<Conversation>();
  const [shown, setShown] = useState<ShownMessages>({
    messages: [],
    more: false,
  });
  if (data && data !== newest) {
    setNewest(data);
    setShown(withNewest(shown, data));
  }

  const [older, setOlder] = useState<"" | "loading" | "failed">("");
  async function loadOlder() {
    const first = shown.messages[0];
    if (!first || older === "loading") return;
    setOlder("loading");
    try {
      const page = await memberApi<Conversation>(
        `${address}?before=${first.id}`,
      );
      setShown((current) =>
        current.messages[0]?.id === first.id
          ? withOlder(current, page)
          : current,
      );
      setOlder("");
    } catch {
      setOlder("failed");
    }
  }

  return {
    conversation: data,
    error,
    reload,
    messages: shown.messages,
    more: shown.more,
    outgoing,
    older,
    loadOlder,
  };
}
