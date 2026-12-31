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
  accountRoles,
  worksOnBoard,
  type AccountRole,
} from "../../lib/accountRoles";
import {
  accountTypeObstacles,
  type AccountSettings,
  type AccountTies,
} from "../../lib/accountSettings";
import { accountType } from "../../lib/accountTypes";
import { failureText } from "../../lib/failureText";
import { notify } from "../../lib/feedback";
import {
  memberApi,
  MemberApiError,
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
      "Your profile, CV, photos and documents are kept and come back when you change back.",
    shown:
      "You get a profile with your certificates and your CV. A captain can invite you to a yacht with your Crew ID.",
    cancel: "Cancel",
    save: "Change",
    saved: "Your account type was changed.",
    positionSaved: "Your position was changed.",
    ties: {
      yachts: (count: number) => plural(count, "yacht", "yachts"),
      yachtsOnBoard: (count: number) =>
        plural(count, "yacht you work on", "yachts you work on"),
    },
    steps: {
      yachts: "Delete the yachts you no longer run",
      yachtsOnBoard: "Leave the yacht",
    },
  },
  tr: {
    title: "Hesap türü",
    text: "BlueDeck’te neler yapabileceğinizi belirler.",
    position: "Pozisyon",
    positionMissing: "Pozisyonunuzu seçin.",
    first: "Önce bunları tamamlayın",
    hidden:
      "Profiliniz, CV’niz, fotoğraflarınız ve belgeleriniz saklanır; eski türe dönünce geri gelir.",
    shown:
      "Sertifikalarınızı ve CV’nizi tuttuğunuz bir profiliniz olur. Kaptanlar sizi Crew ID’nizle yata davet edebilir.",
    cancel: "Vazgeç",
    save: "Değiştir",
    saved: "Hesap türünüz değiştirildi.",
    positionSaved: "Pozisyonunuz değiştirildi.",
    ties: {
      yachts: (count: number) => `${count} yatınız var`,
      yachtsOnBoard: (count: number) => `${count} yatta görevlisiniz`,
    },
    steps: {
      yachts: "Artık yönetmediğiniz yatları silin",
      yachtsOnBoard: "Yattan ayrılın",
    },
  },
} as const;

const places: Record<keyof AccountTies, string> = {
  yachts: "/yachts",
  yachtsOnBoard: "/crew/tasks",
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
  const hadProfile = worksOnBoard(account.role);
  const getsProfile = worksOnBoard(role);
  const unchanged =
    sameType && position === canonicalPosition(account.position);

  function choose(next: AccountRole) {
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
      setProblem(failureText(error, language));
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
          options={accountRoles.map((value) => ({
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
