"use client";

import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { PositionSelect } from "../../components/PositionSelect";
import { Button } from "../../components/ui/Button";
import { Card, Row, Rows } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Fields, FormError, OptionList } from "../../components/ui/Form";
import { Note } from "../../components/ui/State";
import { refreshAccountAccess } from "../../lib/accountAccess";
import {
  accountTypeObstacles,
  type AccountSettings,
  type AccountTies,
} from "../../lib/accountSettings";
import { accountType } from "../../lib/accountTypes";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import {
  canUseCrewWorkspace,
  marketplaceAccountRoles,
  type MarketplaceAccountRole,
} from "../../lib/marketplaceCapabilities";
import {
  memberApi,
  MemberApiError,
  memberApiMessage,
  refreshMemberData,
} from "../../lib/memberApi";
import {
  canonicalPosition,
  getDefaultPositionForAccountType,
} from "../../lib/yachtOperations";

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const copy = {
  en: {
    title: "Account type",
    text: "It decides what you can do on BlueDeck.",
    position: "Position",
    positionMissing: "Choose your position.",
    first: "Finish this first",
    hidden:
      "Your profile, CV, photos and documents are kept, but nobody sees them until you change back.",
    shown:
      "You get a crew profile that others can find in Find Crew. Your photo is shown there too.",
    cancel: "Cancel",
    save: "Change",
    saved: "Your account type was changed.",
    positionSaved: "Your position was changed.",
    ties: {
      yachts: (count: number) => plural(count, "yacht", "yachts"),
      openJobPosts: (count: number) =>
        plural(count, "open job post", "open job posts"),
      yachtsOnBoard: (count: number) =>
        plural(count, "yacht you work on", "yachts you work on"),
      openApplications: (count: number) =>
        plural(count, "open application", "open applications"),
      teamLinks: (count: number) =>
        plural(count, "couple or team link", "couple or team links"),
    },
    steps: {
      yachts: "Delete the yachts you no longer run",
      openJobPosts: "Close or delete them",
      yachtsOnBoard: "Leave the yacht",
      openApplications: "Withdraw them or wait for the answer",
      teamLinks: "End the link",
    },
  },
  tr: {
    title: "Hesap türü",
    text: "BlueDeck’te neler yapabileceğinizi belirler.",
    position: "Pozisyon",
    positionMissing: "Pozisyonunuzu seçin.",
    first: "Önce bunları tamamlayın",
    hidden:
      "Profiliniz, CV’niz, fotoğraflarınız ve belgeleriniz saklanır ama yeniden eski türe dönene kadar kimse göremez.",
    shown:
      "Başkalarının Mürettebat Bul’da bulabileceği bir profiliniz olur. Fotoğrafınız da orada görünür.",
    cancel: "Vazgeç",
    save: "Değiştir",
    saved: "Hesap türünüz değiştirildi.",
    positionSaved: "Pozisyonunuz değiştirildi.",
    ties: {
      yachts: (count: number) => `${count} yatınız var`,
      openJobPosts: (count: number) => `${count} açık ilanınız var`,
      yachtsOnBoard: (count: number) => `${count} yatta görevlisiniz`,
      openApplications: (count: number) => `${count} açık başvurunuz var`,
      teamLinks: (count: number) => `${count} çift veya ekip bağlantınız var`,
    },
    steps: {
      yachts: "Artık yönetmediğiniz yatları silin",
      openJobPosts: "İlanları kapatın veya silin",
      yachtsOnBoard: "Yattan ayrılın",
      openApplications: "Başvuruları geri çekin veya yanıtı bekleyin",
      teamLinks: "Bağlantıyı sonlandırın",
    },
  },
} as const;

const places: Record<keyof AccountTies, string> = {
  yachts: "/yachts",
  openJobPosts: "/hiring",
  yachtsOnBoard: "/crew/tasks",
  openApplications: "/portal/applications",
  teamLinks: "/dashboard",
};

/** Turns the account into another type, or only changes the position. */
export function AccountTypeDialog({
  account,
  onClose,
  onChanged,
}: {
  account: AccountSettings;
  onClose: () => void;
  onChanged: (change?: Pick<AccountSettings, "role" | "position">) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [role, setRole] = useState(account.role);
  const [position, setPosition] = useState(canonicalPosition(account.position));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  const sameType = role === account.role;
  const obstacles = accountTypeObstacles(account.role, role, account.ties);
  const hadProfile = canUseCrewWorkspace(account.role);
  const getsProfile = canUseCrewWorkspace(role);
  const unchanged =
    sameType && position === canonicalPosition(account.position);

  function choose(next: MarketplaceAccountRole) {
    setProblem("");
    setRole(next);
    setPosition(
      next === account.role
        ? canonicalPosition(account.position)
        : getDefaultPositionForAccountType(next),
    );
  }

  async function save() {
    if (!position) {
      setProblem(c.positionMissing);
      return;
    }
    setProblem("");
    setSaving(true);
    const chosen = { role, position };
    try {
      await memberApi("/api/account/type", { method: "POST", body: chosen });
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setSaving(false);
      // Something was added in the meantime: show it instead of the form.
      if (error instanceof MemberApiError && error.code === "open_work") {
        onChanged();
      }
      return;
    }
    onChanged(chosen);
    // Every page asks again what this account may do.
    void refreshAccountAccess();
    refreshMemberData("/api/");
    notify.success(sameType ? c.positionSaved : c.saved);
    onClose();
  }

  return (
    <Dialog
      title={c.title}
      description={c.text}
      busy={saving}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          <Button tone="quiet" disabled={saving} onClick={onClose}>
            {c.cancel}
          </Button>
          <Button
            type="submit"
            tone="primary"
            pending={saving}
            disabled={unchanged || obstacles.length > 0}
          >
            {c.save}
          </Button>
        </>
      }
    >
      <Fields>
        <OptionList
          label={c.title}
          options={marketplaceAccountRoles.map((value) => ({
            value,
            label: accountType(value, language).name,
            detail: accountType(value, language).summary,
          }))}
          value={role}
          disabled={saving}
          onChange={choose}
        />
        {obstacles.length ? (
          <Card title={c.first}>
            <Rows>
              {obstacles.map((tie) => (
                <Row
                  key={tie}
                  href={places[tie]}
                  title={c.ties[tie](account.ties[tie])}
                  detail={c.steps[tie]}
                />
              ))}
            </Rows>
          </Card>
        ) : (
          <>
            <Field label={c.position}>
              {(control) => (
                <PositionSelect
                  control={control}
                  value={position}
                  disabled={saving}
                  onChange={(next) => {
                    setProblem("");
                    setPosition(next);
                  }}
                />
              )}
            </Field>
            {hadProfile === getsProfile ? null : (
              <Note tone="info">{getsProfile ? c.shown : c.hidden}</Note>
            )}
          </>
        )}
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
