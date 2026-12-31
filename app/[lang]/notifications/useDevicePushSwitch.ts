import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import {
  turnOffDevicePush,
  turnOnDevicePush,
  useDevicePush,
} from "../../lib/devicePush";
import { failureText } from "../../lib/failureText";
import { notify } from "../../lib/feedback";
import { MemberApiError } from "../../lib/memberApi";
import { useInstalledApp } from "../../lib/useInstalledApp";

const copy = {
  en: {
    on: "This device now tells you what is new.",
    off: "This device stays quiet from now on.",
    refused:
      "Your browser does not let BlueDeck send notifications. You can allow it in the settings of the browser.",
    refusedInApp:
      "This device does not let BlueDeck send notifications. You can allow it in the settings of the device.",
    failed: "Notifications could not be switched on here.",
  },
  tr: {
    on: "Yenilikler artık bu cihaza bildirilecek.",
    off: "Bu cihaza artık bildirim gelmeyecek.",
    refused:
      "Tarayıcınız BlueDeck’in bildirim göndermesine izin vermiyor. Tarayıcı ayarlarından izin verebilirsiniz.",
    refusedInApp:
      "Bu cihaz BlueDeck’in bildirim göndermesine izin vermiyor. Cihazın ayarlarından izin verebilirsiniz.",
    failed: "Bildirimler burada açılamadı.",
  },
} as const;

/** Switches the notifications of this device and says what happened. */
export function useDevicePushSwitch() {
  const { language } = useLanguage();
  const c = copy[language];
  const state = useDevicePush();
  const installed = useInstalledApp();
  const [busy, setBusy] = useState(false);

  async function change(on: boolean) {
    setBusy(true);
    try {
      if (on) {
        const next = await turnOnDevicePush();
        if (next === "on") notify.success(c.on);
        if (next === "blocked") {
          notify.error(installed ? c.refusedInApp : c.refused);
        }
      } else {
        await turnOffDevicePush();
        notify.info(c.off);
      }
    } catch (problem) {
      notify.error(
        problem instanceof MemberApiError
          ? failureText(problem, language)
          : c.failed,
      );
    } finally {
      setBusy(false);
    }
  }

  return { state, busy, change };
}
