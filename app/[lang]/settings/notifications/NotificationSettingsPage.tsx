"use client";

import { useEffect, useRef } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Card, CardBody, CardHint } from "../../../components/ui/Card";
import { Fields, Switch } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { ErrorState, Loading } from "../../../components/ui/State";
import { askApp, isInApp } from "../../../lib/appShell";
import { keepDevicePush, type DevicePushState } from "../../../lib/devicePush";
import { failureText } from "../../../lib/failureText";
import { notify } from "../../../lib/feedback";
import { memberApi, useMemberData } from "../../../lib/memberApi";
import {
  notificationSettingsAddress,
  notificationTopics,
  type NotificationSettings,
} from "../../../lib/notifications";
import { useSignedInUser } from "../../../lib/signedInUser";
import { useInstalledApp } from "../../../lib/useInstalledApp";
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
    blockedInApp:
      "This device blocks the notifications of BlueDeck. Allow them in the settings of the device.",
    openSettings: "Open the settings",
    email: "By email",
    emailText: "For what you have not seen after a while.",
    what: "What you hear about",
    topics: {
      yacht: [
        "Yacht and crew",
        "Invitations, checklists, defects, work and changes on board",
      ],
      messages: ["Messages", "When somebody writes to you"],
      documents: ["Documents", "Before a document expires"],
    },
    always: "Important news about your account always reaches you.",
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
    blockedInApp:
      "Bu cihaz BlueDeck bildirimlerini engelliyor. Cihazın ayarlarından izin verin.",
    openSettings: "Ayarları aç",
    email: "E-posta ile",
    emailText: "Bir süre görmediğiniz bildirimler için.",
    what: "Neleri haber verelim?",
    topics: {
      yacht: [
        "Yat ve mürettebat",
        "Davetler, kontrol listeleri, arızalar, işler ve değişiklikler",
      ],
      messages: ["Mesajlar", "Biri size yazdığında"],
      documents: ["Belgeler", "Bir belgenin süresi dolmadan önce"],
    },
    always: "Hesabınızla ilgili önemli gelişmeler her zaman bildirilir.",
  },
} as const;

export function NotificationSettingsPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload, change } =
    useMemberData<NotificationSettings>(notificationSettingsAddress, {
      confirmed: true,
    });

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
        notify.error(failureText(problem, language));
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
        </Stack>
      ) : error ? (
        <ErrorState
          message={failureText(error, language)}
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
  const userId = useSignedInUser();
  const installed = useInstalledApp();
  const isBlocked = state === "blocked";

  useEffect(() => {
    if (!isBlocked || !userId) return;
    // Somebody comes back from the settings of the device.
    const look = () => {
      if (document.visibilityState === "visible") void keepDevicePush(userId);
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [isBlocked, userId]);

  return (
    <>
      <Switch
        label={c.device}
        hint={isBlocked && installed ? c.blockedInApp : c.deviceStates[state]}
        checked={state === "on"}
        disabled={busy || !switchable.includes(state)}
        onChange={(on) => void change(on)}
      />
      {isBlocked && installed && isInApp() ? (
        <Button size="small" onClick={() => void askApp("settings")}>
          {c.openSettings}
        </Button>
      ) : null}
    </>
  );
}
