"use client";

import { useState } from "react";
import { ExpiryPill } from "../../../../components/ExpiryPill";
import { useLanguage } from "../../../../components/LanguageProvider";
import { PositionSelect } from "../../../../components/PositionSelect";
import { MessageButton } from "../../../../components/safety/MessageButton";
import { Button } from "../../../../components/ui/Button";
import { Facts } from "../../../../components/ui/Card";
import { Dialog } from "../../../../components/ui/Dialog";
import {
  Field,
  FieldGroup,
  Fields,
  FormError,
} from "../../../../components/ui/Form";
import { useShowMore } from "../../../../components/ui/useShowMore";
import {
  countryNameForLanguage,
  countryOptionFromNationalityValue,
} from "../../../../lib/countries";
import { formatDay } from "../../../../lib/dates";
import { confirmAction, notify } from "../../../../lib/feedback";
import { translatePhrase } from "../../../../lib/i18n";
import { memberApi, MemberApiError } from "../../../../lib/memberApi";
import type { YachtCrewMember } from "../../../../lib/yachtCrew";
import { positionLabel } from "../../../../lib/yachtLabels";
import { canonicalPosition } from "../../../../lib/yachtOperations";

const copy = {
  en: {
    position: "Position on this yacht",
    save: "Save position",
    saved: "Position saved.",
    onBoardSince: "On board since",
    nationality: "Nationality",
    email: "E-mail",
    phone: "Phone",
    papers: "Documents valid until",
    write: "Send a message",
    remove: "Remove from yacht",
    removeTitle: (name: string) => `Remove ${name} from this yacht?`,
    removeText:
      "They no longer see this yacht and its documents. Open checklists stay with you, so you can delete or hand them out again. You can invite them again at any time.",
    removeConfirm: "Remove",
    keep: "Keep on board",
    removed: (name: string) => `${name} is no longer on board.`,
    gone: "This person is no longer on board.",
    failed: "This did not work. Please try again.",
  },
  tr: {
    position: "Bu yattaki pozisyonu",
    save: "Pozisyonu kaydet",
    saved: "Pozisyon kaydedildi.",
    onBoardSince: "Yata katıldı",
    nationality: "Uyruk",
    email: "E-posta",
    phone: "Telefon",
    papers: "Belgelerin geçerlilik tarihi",
    write: "Mesaj gönder",
    remove: "Yattan çıkar",
    removeTitle: (name: string) => `${name} yattan çıkarılsın mı?`,
    removeText:
      "Artık bu yatı ve belgelerini görmez. Açık kontrol listeleri sizde kalır; silebilir ya da başkasına verebilirsiniz. İstediğiniz zaman yeniden davet edebilirsiniz.",
    removeConfirm: "Çıkar",
    keep: "Yatta kalsın",
    removed: (name: string) => `${name} artık yatta değil.`,
    gone: "Bu kişi artık yatta değil.",
    failed: "İşlem tamamlanamadı. Lütfen tekrar deneyin.",
  },
} as const;

export function CrewMemberDialog({
  yachtId,
  member,
  onClose,
  onChanged,
}: {
  yachtId: string;
  member: YachtCrewMember;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [position, setPosition] = useState(member.position);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [problem, setProblem] = useState("");
  const path = `/api/yachts/${yachtId}/crew/${member.membershipId}`;
  const changed =
    canonicalPosition(position) !== canonicalPosition(member.position);
  const nationality = countryOptionFromNationalityValue(member.nationality);
  const papers = useShowMore(member.papers, 8);

  function explain(error: unknown) {
    setProblem(
      error instanceof MemberApiError && error.code === "member_not_found"
        ? c.gone
        : c.failed,
    );
  }

  async function savePosition() {
    setProblem("");
    setBusy("save");
    try {
      await memberApi(path, { method: "PATCH", body: { position } });
      onChanged();
      notify.success(c.saved);
      onClose();
    } catch (error) {
      explain(error);
      setBusy(null);
    }
  }

  async function remove() {
    const confirmed = await confirmAction({
      title: c.removeTitle(member.name),
      message: c.removeText,
      confirmLabel: c.removeConfirm,
      cancelLabel: c.keep,
    });
    if (!confirmed) return;
    setProblem("");
    setBusy("remove");
    try {
      await memberApi(path, { method: "DELETE" });
      onChanged();
      notify.success(c.removed(member.name));
      onClose();
    } catch (error) {
      explain(error);
      setBusy(null);
    }
  }

  return (
    <Dialog
      title={member.name}
      description={[positionLabel(member.position, language), member.crewId]
        .filter(Boolean)
        .join(" · ")}
      busy={busy !== null}
      onClose={onClose}
      onSubmit={() => void savePosition()}
      footer={
        <>
          <Button
            tone="danger"
            pending={busy === "remove"}
            disabled={busy !== null}
            onClick={() => void remove()}
          >
            {c.remove}
          </Button>
          {changed ? null : (
            <MessageButton
              subject={{ kind: "crew_member", id: member.membershipId }}
              tone="primary"
              disabled={busy !== null}
            >
              {c.write}
            </MessageButton>
          )}
          {changed ? (
            <Button
              type="submit"
              tone="primary"
              pending={busy === "save"}
              disabled={busy !== null}
            >
              {c.save}
            </Button>
          ) : null}
        </>
      }
    >
      <Fields>
        <Field label={c.position}>
          {(control) => (
            <PositionSelect
              control={control}
              value={position}
              disabled={busy !== null}
              onChange={setPosition}
            />
          )}
        </Field>
        <FormError message={problem} />
        <Facts
          items={[
            {
              label: c.phone,
              value: member.phone ? (
                <a href={`tel:${member.phone.replace(/[^\d+]/g, "")}`}>
                  {member.phone}
                </a>
              ) : null,
            },
            {
              label: c.email,
              value: member.email ? (
                <a href={`mailto:${member.email}`}>{member.email}</a>
              ) : null,
            },
            {
              label: c.nationality,
              value: nationality
                ? `${nationality.flag} ${countryNameForLanguage(nationality, language)}`
                : member.nationality,
            },
            {
              label: c.onBoardSince,
              value: formatDay(member.since, language),
            },
          ]}
        />
        {member.papers.length ? (
          <FieldGroup label={c.papers}>
            <Facts
              items={papers.shown.map((paper) => ({
                label: translatePhrase(paper.name, language),
                value: <ExpiryPill date={paper.expiryDate} />,
              }))}
            />
            {papers.more}
          </FieldGroup>
        ) : null}
      </Fields>
    </Dialog>
  );
}
