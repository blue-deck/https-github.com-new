"use client";

import { LogOut, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { MessageButton } from "../../../components/safety/MessageButton";
import { Button, TextButton } from "../../../components/ui/Button";
import { Card, CardFooter, CardBody, Facts } from "../../../components/ui/Card";
import { ActionRow } from "../../../components/ui/Page";
import { formatCountryWithFlag } from "../../../lib/countries";
import { formatDay } from "../../../lib/dates";
import { confirmAction, notify } from "../../../lib/feedback";
import { memberApi, refreshMemberData } from "../../../lib/memberApi";
import { positionLabel } from "../../../lib/yachtLabels";
import type { YachtOverview } from "../../../lib/yachtOverview";
import { yachtTypeLabel } from "../../../lib/yachtTypes";

const copy = {
  en: {
    title: "About the yacht",
    type: "Type",
    model: "Model",
    flag: "Flag",
    crewSize: "Crew size",
    captain: "Captain",
    position: "Your position",
    since: "On board since",
    edit: "Edit details",
    remove: "Delete yacht",
    write: "Write to the captain",
    leave: "Leave the yacht",
    leaveTitle: (yacht: string) => `Leave ${yacht}?`,
    leaveText:
      "You no longer see this yacht, and the captain no longer sees your details. Download the PDFs you want to keep first. Only the captain can add you again.",
    leaveConfirm: "Leave",
    stay: "Stay",
    left: (yacht: string) => `You left ${yacht}.`,
    leaveFailed: "This did not work. Please try again.",
  },
  tr: {
    title: "Yat hakkında",
    type: "Tür",
    model: "Model",
    flag: "Bayrak",
    crewSize: "Mürettebat sayısı",
    captain: "Kaptan",
    position: "Göreviniz",
    since: "Yata katıldığınız gün",
    edit: "Bilgileri düzenle",
    remove: "Yatı sil",
    write: "Kaptana yaz",
    leave: "Yattan ayrıl",
    leaveTitle: (yacht: string) =>
      `${yacht} yatından ayrılmak istiyor musunuz?`,
    leaveText:
      "Bu yatı artık göremezsiniz, kaptan da sizin bilgilerinizi göremez. Saklamak istediğiniz PDF’leri önce indirin. Sizi yalnızca kaptan yeniden ekleyebilir.",
    leaveConfirm: "Ayrıl",
    stay: "Kal",
    left: (yacht: string) => `${yacht} yatından ayrıldınız.`,
    leaveFailed: "İşlem tamamlanamadı. Lütfen tekrar deneyin.",
  },
} as const;

/**
 * The details of the yacht at the end of its page, with what is rarely needed:
 * the captain edits or deletes it, the crew writes to the captain or leaves.
 */
export function YachtDetails({
  overview: { yacht, boarding },
  locked,
  onEdit,
  onDelete,
}: {
  overview: YachtOverview;
  /** Until the server has confirmed what stands here. */
  locked: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <Card title={c.title}>
      <CardBody>
        <Facts
          items={[
            boarding && { label: c.captain, value: boarding.captainName },
            boarding && {
              label: c.position,
              value: positionLabel(boarding.position, language),
            },
            boarding && {
              label: c.since,
              value: formatDay(boarding.since, language),
            },
            {
              label: c.type,
              value: yacht.yachtType
                ? yachtTypeLabel(yacht.yachtType, language)
                : "",
            },
            { label: c.model, value: yacht.model },
            {
              label: c.flag,
              value: formatCountryWithFlag(yacht.flag || "", language),
            },
            boarding ? null : { label: c.crewSize, value: yacht.crewSize },
          ]}
        />
      </CardBody>
      <CardFooter>
        <ActionRow>
          {boarding ? (
            <>
              <MessageButton subject={{ kind: "captain", id: yacht.id }}>
                {c.write}
              </MessageButton>
              <LeaveButton yacht={yacht} membershipId={boarding.membershipId} />
            </>
          ) : (
            <>
              <Button icon={Pencil} disabled={locked} onClick={onEdit}>
                {c.edit}
              </Button>
              <TextButton tone="danger" icon={Trash2} onClick={onDelete}>
                {c.remove}
              </TextButton>
            </>
          )}
        </ActionRow>
      </CardFooter>
    </Card>
  );
}

function LeaveButton({
  yacht,
  membershipId,
}: {
  yacht: YachtOverview["yacht"];
  membershipId: string;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const [leaving, setLeaving] = useState(false);

  async function leave() {
    const confirmed = await confirmAction({
      title: c.leaveTitle(yacht.name),
      message: c.leaveText,
      confirmLabel: c.leaveConfirm,
      cancelLabel: c.stay,
    });
    if (!confirmed) return;
    setLeaving(true);
    try {
      await memberApi(`/api/yachts/${yacht.id}/crew/${membershipId}`, {
        method: "DELETE",
      });
      notify.success(c.left(yacht.name));
      router.replace("/yachts");
      refreshMemberData("/api/yachts", "/api/crew/", "/api/account/");
    } catch {
      notify.error(c.leaveFailed);
      setLeaving(false);
    }
  }

  return (
    <TextButton
      tone="danger"
      icon={LogOut}
      disabled={leaving}
      onClick={() => void leave()}
    >
      {c.leave}
    </TextButton>
  );
}
