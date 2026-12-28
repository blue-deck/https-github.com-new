"use client";

import { LockKeyhole } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button, ExternalButton } from "../../../components/ui/Button";
import { Card, CardBody } from "../../../components/ui/Card";
import {
  Field,
  Fields,
  FormActions,
  FormError,
} from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
  Note,
} from "../../../components/ui/State";
import { confirmAction, notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import {
  memberApi,
  MemberApiError,
  memberApiMessage,
  useMemberData,
} from "../../../lib/memberApi";
import styles from "./mail-service.module.css";

const copy = {
  en: {
    title: "E-mail notifications",
    text: "BlueDeck also tells its members by e-mail about what they have not seen yet.",
    back: "Administration",
    denied: "This page is for BlueDeck administrators",
    active: "E-mails are being sent",
    activeText:
      "Members who have not seen something after a while get an e-mail. Everybody can switch it off in the settings.",
    inactive: "No e-mails are sent at the moment",
    inactiveText:
      "Notifications on phones and computers work without it. E-mails need a key of Brevo, the service that already sends your sign-up e-mails.",
    stop: "Stop sending",
    stopTitle: "Stop the e-mails?",
    stopMessage:
      "Members then only hear from BlueDeck on their phones and computers. The key is deleted.",
    cancel: "Cancel",
    stopped: "No more e-mails are sent.",
    how: "How to get the key",
    steps: [
      "Sign in to Brevo.",
      "Open the menu at the top right and choose “SMTP & API”, then “API Keys”.",
      "Create a new key with the name BlueDeck and copy it.",
      "Paste it here. BlueDeck sends you an e-mail to try it out.",
    ],
    open: "Open Brevo",
    key: "API key",
    keyHint: "It starts with “xkeysib-”. Nobody can see it here afterwards.",
    save: "Try it and switch on",
    saved: "E-mails are switched on. You have just received the first one.",
    answer: "Brevo answered:",
    addresses:
      "If Brevo does not know the address BlueDeck writes from, switch off the blocking of unknown IP addresses under “Security” in Brevo.",
  },
  tr: {
    title: "E-posta bildirimleri",
    text: "BlueDeck, üyelerine henüz görmedikleri gelişmeleri e-posta ile de haber verir.",
    back: "Yönetim",
    denied: "Bu sayfa BlueDeck yöneticileri içindir",
    active: "E-postalar gönderiliyor",
    activeText:
      "Bir gelişmeyi bir süre görmeyen üyeye e-posta gider. Herkes bunu ayarlardan kapatabilir.",
    inactive: "Şu anda e-posta gönderilmiyor",
    inactiveText:
      "Telefon ve bilgisayar bildirimleri bu olmadan da çalışır. E-posta için, kayıt e-postalarınızı zaten gönderen Brevo hizmetinin bir anahtarı gerekir.",
    stop: "Göndermeyi durdur",
    stopTitle: "E-postalar durdurulsun mu?",
    stopMessage:
      "Üyeler yeniliklerden yalnızca telefon ve bilgisayar bildirimleriyle haberdar olur. Anahtar silinir.",
    cancel: "Vazgeç",
    stopped: "Artık e-posta gönderilmiyor.",
    how: "Anahtar nasıl alınır?",
    steps: [
      "Brevo hesabınıza girin.",
      "Sağ üstteki menüden “SMTP & API”yi, ardından “API Keys”i açın.",
      "BlueDeck adıyla yeni bir anahtar oluşturup kopyalayın.",
      "Aşağıya yapıştırın. BlueDeck denemek için size bir e-posta gönderir.",
    ],
    open: "Brevo’yu aç",
    key: "API anahtarı",
    keyHint:
      "“xkeysib-” ile başlar. Kaydedildikten sonra burada kimse göremez.",
    save: "Dene ve aç",
    saved: "E-postalar açıldı. İlkini az önce siz aldınız.",
    answer: "Brevo’nun yanıtı:",
    addresses:
      "Brevo, BlueDeck’in yazdığı adresi tanımadığını söylerse Brevo’da “Security” bölümünden bilinmeyen IP adreslerini engellemeyi kapatın.",
  },
} as const;

const address = "/api/admin/mail-service";

export function MailServicePage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload, change } = useMemberData<{ active: boolean }>(
    address,
  );

  async function stop() {
    const confirmed = await confirmAction({
      title: c.stopTitle,
      message: c.stopMessage,
      confirmLabel: c.stop,
      cancelLabel: c.cancel,
    });
    if (!confirmed) return;
    try {
      await memberApi(address, { method: "DELETE" });
      change((current) => ({ ...current, active: false }));
      notify.info(c.stopped);
    } catch (problem) {
      notify.error(translatePhrase(memberApiMessage(problem), language));
    }
  }

  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/admin", label: c.back }}
      />
      {error?.status === 403 ? (
        <EmptyState icon={LockKeyhole} title={c.denied} />
      ) : !data ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading rows={2} />
        )
      ) : data.active ? (
        <Note
          tone="success"
          title={c.active}
          actions={
            <Button size="small" onClick={() => void stop()}>
              {c.stop}
            </Button>
          }
        >
          {c.activeText}
        </Note>
      ) : (
        <Stack>
          <Note tone="warning" title={c.inactive}>
            {c.inactiveText}
          </Note>
          <KeyForm
            onSaved={() => change((current) => ({ ...current, active: true }))}
          />
        </Stack>
      )}
    </Page>
  );
}

function KeyForm({ onSaved }: { onSaved: () => void }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function save() {
    setSaving(true);
    setProblem("");
    try {
      await memberApi(address, {
        method: "PUT",
        body: { key: key.trim(), language },
      });
      notify.success(c.saved);
      onSaved();
    } catch (failure) {
      const text = memberApiMessage(failure);
      setProblem(
        failure instanceof MemberApiError && failure.code === "mail_refused"
          ? `${c.answer} “${text}” ${c.addresses}`
          : translatePhrase(text, language),
      );
      setSaving(false);
    }
  }

  return (
    <Card
      title={c.how}
      actions={
        <ExternalButton
          size="small"
          href="https://app.brevo.com/settings/keys/api"
        >
          {c.open}
        </ExternalButton>
      }
    >
      <CardBody>
        <ol className={styles.steps}>
          {c.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Fields>
            <FormError message={problem} />
            <Field label={c.key} hint={c.keyHint}>
              {(control) => (
                <input
                  {...control}
                  type="password"
                  // A browser would offer to keep it as a password.
                  autoComplete="off"
                  data-1p-ignore
                  spellCheck={false}
                  value={key}
                  onChange={(event) => setKey(event.target.value)}
                />
              )}
            </Field>
          </Fields>
          <FormActions>
            <Button
              type="submit"
              tone="primary"
              pending={saving}
              disabled={!key.trim()}
            >
              {c.save}
            </Button>
          </FormActions>
        </form>
      </CardBody>
    </Card>
  );
}
