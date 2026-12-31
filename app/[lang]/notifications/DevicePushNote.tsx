"use client";

import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Note } from "../../components/ui/State";
import { useDevicePushSwitch } from "./useDevicePushSwitch";

const copy = {
  en: {
    title: "Hear about it at once",
    text: "Get a notification on this device when somebody writes to you, invites you or hands you a task.",
    turnOn: "Switch on notifications",
    installTitle: "Notifications on your iPhone",
    installText:
      "Put BlueDeck on your home screen first: tap Share in Safari, then “Add to Home Screen”. Open BlueDeck from there and switch on notifications.",
  },
  tr: {
    title: "Anında haberiniz olsun",
    text: "Mesaj, davet veya yeni bir görev geldiğinde bu cihaza bildirim gönderelim.",
    turnOn: "Bildirimleri aç",
    installTitle: "iPhone’unuza bildirim gelsin",
    installText:
      "Önce BlueDeck’i ana ekranınıza ekleyin: Safari’de Paylaş’a, ardından “Ana Ekrana Ekle”ye dokunun. BlueDeck’i oradan açıp bildirimleri açın.",
  },
} as const;

/** The offer to switch on notifications, as long as they are off here. */
export function DevicePushNote() {
  const c = copy[useLanguage().language];
  const { state, busy, change } = useDevicePushSwitch();
  if (state === "needs-install") {
    return <Note title={c.installTitle}>{c.installText}</Note>;
  }
  if (state !== "off") return null;
  return (
    <Note
      title={c.title}
      actions={
        <Button
          tone="primary"
          size="small"
          pending={busy}
          onClick={() => void change(true)}
        >
          {c.turnOn}
        </Button>
      }
    >
      {c.text}
    </Note>
  );
}
