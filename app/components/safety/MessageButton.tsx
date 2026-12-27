"use client";

import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApi, memberApiMessage } from "../../lib/memberApi";
import type { MemberSubject } from "../../lib/memberSubjects";
import { useLanguage } from "../LanguageProvider";
import { Button, TextButton } from "../ui/Button";

/** Opens the conversation with somebody, or begins one. */
export function MessageButton({
  subject,
  look = "button",
  children,
  ...props
}: {
  subject: MemberSubject;
  look?: "button" | "text";
} & Pick<
  ComponentProps<typeof Button>,
  "tone" | "size" | "disabled" | "children"
>) {
  const { language } = useLanguage();
  const router = useRouter();
  const [opening, setOpening] = useState(false);

  async function open() {
    setOpening(true);
    try {
      const { conversationId } = await memberApi<{ conversationId: string }>(
        "/api/messages",
        { method: "POST", body: subject },
      );
      router.push(`/messages/${conversationId}`);
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
      setOpening(false);
    }
  }

  return look === "text" ? (
    <TextButton
      tone="quiet"
      icon={MessageCircle}
      disabled={opening || props.disabled}
      onClick={() => void open()}
    >
      {children}
    </TextButton>
  ) : (
    <Button
      {...props}
      icon={MessageCircle}
      pending={opening}
      onClick={() => void open()}
    >
      {children}
    </Button>
  );
}
