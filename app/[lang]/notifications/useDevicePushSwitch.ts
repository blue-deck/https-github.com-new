import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import {
  turnOffDevicePush,
  turnOnDevicePush,
  useDevicePush,
} from "../../lib/devicePush";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApiMessage, MemberApiError } from "../../lib/memberApi";

const copy = {
  en: {
    on: "This device now tells you what is new.",
    off: "This device stays quiet from now on.",
    refused:
      "Your browser does not let BlueDeck send notifications. You can allow it in the settings of the browser.",
    failed: "Notifications could not be switched on in this browser.",
  },
  tr: {
    on: "Yenilikler artık bu cihaza bildirilecek.",
    off: "Bu cihaza artık bildirim gelmeyecek.",
    refused:
      "Tarayıcınız BlueDeck’in bildirim göndermesine izin vermiyor. Tarayıcı ayarlarından izin verebilirsiniz.",
    failed: "Bu tarayıcıda bildirimler açılamadı.",
  },
} as const;

/** Switches the notifications of this device and says what happened. */
export function useDevicePushSwitch() {
  const { language } = useLanguage();
  const c = copy[language];
  const state = useDevicePush();
  const [busy, setBusy] = useState(false);

  async function change(on: boolean) {
    setBusy(true);
    try {
      if (on) {
        const next = await turnOnDevicePush();
        if (next === "on") notify.success(c.on);
        if (next === "blocked") notify.error(c.refused);
      } else {
        await turnOffDevicePush();
        notify.info(c.off);
      }
    } catch (problem) {
      notify.error(
        problem instanceof MemberApiError
          ? translatePhrase(memberApiMessage(problem), language)
          : c.failed,
      );
    } finally {
      setBusy(false);
    }
  }

  return { state, busy, change };
}
