"use client";

import { Search } from "lucide-react";
import { useRef, useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Card, CardBody, CardHint, Row, Rows } from "../../../components/ui/Card";
import { Fields, Switch } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { ErrorState, Loading } from "../../../components/ui/State";
import { jobSearchLabel } from "../../jobs/jobSearchTerms";
import { useAccountAccess } from "../../../lib/accountAccess";
import type { DevicePushState } from "../../../lib/devicePush";
import { notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import {
  memberApi,
  memberApiMessage,
  useMemberData,
} from "../../../lib/memberApi";
import {
  jobAlertsAddress,
  notificationSettingsAddress,
  notificationTopics,
  type JobAlert,
  type NotificationSettings,
} from "../../../lib/notifications";
import { useDevicePushSwitch } from "../../notifications/useDevicePushSwitch";

const copy = {
  en: {
    settings: "Settings",
    title: "Notifications",
    how: "How you hear about it",
    device: "On this device",
    deviceStates: {
      checking: "",
      on: "Notifications arrive even when BlueDeck is closed. You stay signed in here.",
      off: "Notifications even when BlueDeck is closed. You stay signed in here.",
      blocked:
        "Your browser blocks notifications. Allow them for BlueDeck in the settings of the browser, then load this page again.",
      "needs-install":
        "On an iPhone, put BlueDeck on your home screen first: tap Share in Safari, then “Add to Home Screen”.",
      unsupported: "This browser cannot receive notifications.",
    },
    email: "By e-mail",
    emailText: "For what you have not seen after a while.",
    what: "What you hear about",
    topics: {
      work: ["Jobs", "Job posts, applications and decisions"],
      yacht: ["Yacht and crew", "Invitations, checklists and changes on board"],
      messages: ["Messages", "When somebody writes to you"],
      documents: ["Documents", "Before a document expires"],
    },
    always: "Important news about your account always reaches you.",
    alerts: "Alerts for new jobs",
    none: "Choose what you are looking for on the job page, then tap “Tell me about new jobs”.",
    jobs: "Find a job",
    remove: "Remove",
    removed: "Removed. You no longer hear about this search.",
  },
  tr: {
    settings: "Ayarlar",
    title: "Bildirimler",
    how: "Nasıl haber verelim?",
    device: "Bu cihazda",
    deviceStates: {
      checking: "",
      on: "BlueDeck kapalıyken de bildirim gelir. Bu cihazda oturumunuz açık kalır.",
      off: "BlueDeck kapalıyken de bildirim gelsin. Bu cihazda oturumunuz açık kalır.",
      blocked:
        "Tarayıcınız bildirimleri engelliyor. Tarayıcı ayarlarından BlueDeck’e izin verip bu sayfayı yenileyin.",
      "needs-install":
        "iPhone’da önce BlueDeck’i ana ekranınıza ekleyin: Safari’de Paylaş’a, ardından “Ana Ekrana Ekle”ye dokunun.",
      unsupported: "Bu tarayıcı bildirim alamıyor.",
    },
    email: "E-posta ile",
    emailText: "Bir süre görmediğiniz bildirimler için.",
    what: "Neleri haber verelim?",
    topics: {
      work: ["İş", "İlanlar, başvurular ve kararlar"],
      yacht: [
        "Yat ve mürettebat",
        "Davetler, kontrol listeleri, değişiklikler",
      ],
      messages: ["Mesajlar", "Biri size yazdığında"],
      documents: ["Belgeler", "Bir belgenin süresi dolmadan önce"],
    },
    always: "Hesabınızla ilgili önemli gelişmeler her zaman bildirilir.",
    alerts: "Yeni ilan uyarıları",
    none: "İş ilanları sayfasında aradığınız işi seçip “Yeni ilanları haber ver”e dokunun.",
    jobs: "İş ilanları",
    remove: "Kaldır",
    removed: "Kaldırıldı. Bu arama için artık haber verilmeyecek.",
  },
} as const;

export function NotificationSettingsPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload, change } =
    useMemberData<NotificationSettings>(notificationSettingsAddress, {
      confirmed: true,
    });
  const appliesForJobs =
    useAccountAccess().capabilities?.canApplyToJobs === true;

  // One after the other: every change says how all of them stand now.
  const saving = useRef(Promise.resolve());

  /** Shows the change at once and takes it back if it could not be saved. */
  function save(
    settings: Partial<Pick<NotificationSettings, "topicsOff" | "byEmail">>,
  ) {
    change((current) => ({ ...current, ...settings }));
    saving.current = saving.current
      .then(() =>
        memberApi<void>(notificationSettingsAddress, {
          method: "PATCH",
          body: settings,
        }),
      )
      .catch((problem) => {
        notify.error(translatePhrase(memberApiMessage(problem), language));
        void reload();
      });
  }

  return (
    <Page width="narrow" busy={loading}>
      <PageHeader
        title={c.title}
        back={{ href: "/settings", label: c.settings }}
      />
      {data ? (
        <Stack>
          <Card title={c.how}>
            <CardBody>
              <Fields>
                <DeviceSwitch />
                {data.sendsEmail ? (
                  <Switch
                    label={c.email}
                    hint={c.emailText}
                    checked={data.byEmail}
                    onChange={(byEmail) => save({ byEmail })}
                  />
                ) : null}
              </Fields>
            </CardBody>
          </Card>

          <Card title={c.what}>
            <CardBody>
              <Fields>
                {notificationTopics.map((topic) => (
                  <Switch
                    key={topic}
                    label={c.topics[topic][0]}
                    hint={c.topics[topic][1]}
                    checked={!data.topicsOff.includes(topic)}
                    onChange={(on) =>
                      save({
                        topicsOff: on
                          ? data.topicsOff.filter((other) => other !== topic)
                          : [...data.topicsOff, topic],
                      })
                    }
                  />
                ))}
                <CardHint>{c.always}</CardHint>
              </Fields>
            </CardBody>
          </Card>

          {appliesForJobs || data.jobAlerts.length ? (
            <JobAlerts
              alerts={data.jobAlerts}
              onRemoved={(id) =>
                change((current) => ({
                  ...current,
                  jobAlerts: current.jobAlerts.filter(
                    (alert) => alert.id !== id,
                  ),
                }))
              }
            />
          ) : null}
        </Stack>
      ) : error ? (
        <ErrorState
          message={translatePhrase(memberApiMessage(error), language)}
          onRetry={() => void reload()}
        />
      ) : (
        <Loading rows={5} />
      )}
    </Page>
  );
}

const switchable: DevicePushState[] = ["on", "off"];

function DeviceSwitch() {
  const c = copy[useLanguage().language];
  const { state, busy, change } = useDevicePushSwitch();
  return (
    <Switch
      label={c.device}
      hint={c.deviceStates[state]}
      checked={state === "on"}
      disabled={busy || !switchable.includes(state)}
      onChange={(on) => void change(on)}
    />
  );
}

function JobAlerts({
  alerts,
  onRemoved,
}: {
  alerts: JobAlert[];
  onRemoved: (id: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [removing, setRemoving] = useState("");

  async function remove(id: string) {
    setRemoving(id);
    try {
      await memberApi(`${jobAlertsAddress}/${id}`, { method: "DELETE" });
      onRemoved(id);
      notify.info(c.removed);
    } catch (problem) {
      notify.error(translatePhrase(memberApiMessage(problem), language));
    } finally {
      setRemoving("");
    }
  }

  return (
    <Card
      title={c.alerts}
      actions={
        <ButtonLink href="/jobs" size="small" icon={Search}>
          {c.jobs}
        </ButtonLink>
      }
    >
      {alerts.length ? (
        <Rows>
          {alerts.map(({ id, search }) => (
            <Row
              key={id}
              icon={Search}
              title={jobSearchLabel(search, language)}
              trailing={
                <Button
                  size="small"
                  pending={removing === id}
                  disabled={Boolean(removing)}
                  onClick={() => void remove(id)}
                >
                  {c.remove}
                </Button>
              }
            />
          ))}
        </Rows>
      ) : (
        <CardBody>
          <CardHint>{c.none}</CardHint>
        </CardBody>
      )}
    </Card>
  );
}
