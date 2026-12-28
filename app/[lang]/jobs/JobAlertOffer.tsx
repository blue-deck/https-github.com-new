"use client";

import { Bell, BellRing } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import styles from "../../components/search/SearchPage.module.css";
import { Button } from "../../components/ui/Button";
import { useAccountAccess } from "../../lib/accountAccess";
import { confirmAction, notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
  useMemberData,
} from "../../lib/memberApi";
import {
  jobAlertsAddress,
  notificationSettingsAddress,
  type JobAlert,
  type NotificationSettings,
} from "../../lib/notifications";
import {
  canonicalPublicJobSearchFilters,
  type PublicJobSearchFilters,
} from "../../lib/publicJobSearch";
import { useDevicePushSwitch } from "../notifications/useDevicePushSwitch";

const copy = {
  en: {
    title: "Hear about new jobs",
    text: "We tell you as soon as a new job post fits this search.",
    tellMe: "Tell me",
    on: "Switched on",
    done: "You will hear about every new job post for this search.",
    ended: "You no longer hear about new job posts for this search.",
    deviceTitle: "Also on this device?",
    deviceText:
      "BlueDeck can send a notification to this device as soon as there is a new job post.",
    deviceYes: "Switch on",
    deviceNo: "Not now",
  },
  tr: {
    title: "Yeni ilanlardan haberiniz olsun",
    text: "Bu aramaya uyan yeni bir ilan çıkınca size hemen haber verelim.",
    tellMe: "Haber ver",
    on: "Haber veriliyor",
    done: "Bu aramaya uyan her yeni ilanı size haber vereceğiz.",
    ended: "Bu arama için artık haber verilmeyecek.",
    deviceTitle: "Bu cihaza da bildirim gelsin mi?",
    deviceText: "Yeni ilan çıktığı anda bu cihaza bildirim gönderebiliriz.",
    deviceYes: "Bildirimleri aç",
    deviceNo: "Şimdi değil",
  },
} as const;

/** Keeps the search and tells the member about every new post that fits. */
export function JobAlertOffer({
  filters,
}: {
  filters: PublicJobSearchFilters;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const account = useAccountAccess();
  const usable = account.capabilities?.canApplyToJobs === true;
  const settings = useMemberData<NotificationSettings>(
    usable ? notificationSettingsAddress : null,
  );
  const device = useDevicePushSwitch();
  const [busy, setBusy] = useState(false);
  const search = canonicalPublicJobSearchFilters({
    ...filters,
    sort: "newest",
  });
  const alert = settings.data?.jobAlerts.find(
    (entry) => entry.search === search,
  );

  async function change() {
    if (!usable) {
      const page = search ? `/jobs?${search}` : "/jobs";
      router.push(`/login?next=${encodeURIComponent(page)}`);
      return;
    }
    setBusy(true);
    try {
      if (alert) {
        await memberApi(`${jobAlertsAddress}/${alert.id}`, {
          method: "DELETE",
        });
        settings.change((current) => ({
          ...current,
          jobAlerts: current.jobAlerts.filter(({ id }) => id !== alert.id),
        }));
        notify.info(c.ended);
      } else {
        const saved = await memberApi<{ alert: JobAlert }>(jobAlertsAddress, {
          method: "POST",
          body: { search },
        });
        settings.change((current) => ({
          ...current,
          jobAlerts: [...current.jobAlerts, saved.alert],
        }));
        notify.success(c.done);
        setBusy(false);
        await offerDevice();
      }
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
      refreshMemberData(notificationSettingsAddress);
    } finally {
      setBusy(false);
    }
  }

  async function offerDevice() {
    if (device.state !== "off") return;
    const wanted = await confirmAction({
      title: c.deviceTitle,
      message: c.deviceText,
      confirmLabel: c.deviceYes,
      cancelLabel: c.deviceNo,
      tone: "default",
    });
    if (wanted) await device.change(true);
  }

  // Captains look for crew, not for work.
  if (!usable && account.status !== "signed-out") return null;
  return (
    <aside className={styles.offer}>
      <div>
        <h2>{c.title}</h2>
        <p>{c.text}</p>
      </div>
      <Button
        icon={alert ? BellRing : Bell}
        aria-pressed={usable ? Boolean(alert) : undefined}
        pending={busy}
        disabled={usable && !settings.data}
        onClick={() => void change()}
      >
        {alert ? c.on : c.tellMe}
      </Button>
    </aside>
  );
}
