"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Facts } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { FormError } from "../../../components/ui/Form";
import { Stack } from "../../../components/ui/Page";
import { useCopy } from "../../../components/ui/useCopy";
import { formatMoment } from "../../../lib/dates";
import { notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import {
  changeMemberData,
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../../../lib/memberApi";
import type { SiteError } from "../../../lib/siteErrors";
import styles from "./siteErrors.module.css";

const copy = {
  en: {
    title: "Site error",
    side: "Where",
    sides: { browser: "In the browser", server: "On the server" },
    place: "Page or part",
    times: "How often",
    first: "First",
    last: "Last",
    build: "Version",
    copy: "Copy",
    copied: "Copied",
    done: "Take off the list",
    gone: "Taken off the list. If it happens again, it comes back.",
  },
  tr: {
    title: "Site hatası",
    side: "Nerede",
    sides: { browser: "Tarayıcıda", server: "Sunucuda" },
    place: "Sayfa veya bölüm",
    times: "Kaç kez",
    first: "İlk",
    last: "Son",
    build: "Sürüm",
    copy: "Kopyala",
    copied: "Kopyalandı",
    done: "Listeden sil",
    gone: "Listeden silindi. Yeniden olursa tekrar görünür.",
  },
} as const;

/** Everything that is known about a fault, to hand on to whoever mends it. */
export function SiteErrorDialog({
  fault,
  onClose,
}: {
  fault: SiteError;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, copy: copyText } = useCopy();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function takeOff() {
    setBusy(true);
    setProblem("");
    try {
      await memberApi(`/api/admin/site-errors/${fault.id}`, {
        method: "DELETE",
      });
      changeMemberData<{ errors: SiteError[] }>(
        "/api/admin/site-errors",
        (list) => ({
          errors: list.errors.filter(({ id }) => id !== fault.id),
        }),
      );
      refreshMemberData("/api/admin/overview");
      notify.success(c.gone);
      onClose();
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={c.title}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <Button
            icon={copied ? Check : Copy}
            disabled={busy}
            onClick={() => void copyText(asText(fault))}
          >
            {copied ? c.copied : c.copy}
          </Button>
          <Button tone="primary" pending={busy} onClick={() => void takeOff()}>
            {c.done}
          </Button>
        </>
      }
    >
      <Stack>
        <p className={styles.message}>{fault.message}</p>
        {fault.detail ? (
          <pre className={styles.detail}>{fault.detail}</pre>
        ) : null}
        <Facts
          items={[
            { label: c.side, value: c.sides[fault.side] },
            { label: c.place, value: fault.place },
            { label: c.times, value: String(fault.times) },
            { label: c.first, value: formatMoment(fault.firstAt, language) },
            { label: c.last, value: formatMoment(fault.lastAt, language) },
            { label: c.build, value: fault.build.slice(0, 7) },
          ]}
        />
        <FormError message={problem} />
      </Stack>
    </Dialog>
  );
}

function asText(fault: SiteError) {
  return [
    `${fault.message}`,
    `${fault.side}: ${fault.place}`,
    `${fault.times} times, ${fault.firstAt} to ${fault.lastAt}`,
    fault.build && `version ${fault.build}`,
    fault.detail,
  ]
    .filter(Boolean)
    .join("\n");
}
