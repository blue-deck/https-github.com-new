"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { RecordWindow } from "../../../../components/RecordWindow";
import { serviceTones } from "../../../../components/ServiceRow";
import { Button } from "../../../../components/ui/Button";
import { Pill } from "../../../../components/ui/Card";
import {
  dueText,
  hoursText,
  intervalText,
  serviceLabel,
} from "../../../../lib/careTexts";
import { localDay } from "../../../../lib/checklists";
import { formatDay } from "../../../../lib/dates";
import {
  serviceState,
  type Equipment,
  type Service,
} from "../../../../lib/yachtCare";
import type { CareHelp } from "./EquipmentDialog";
import { ServiceDialog } from "./ServiceDialog";
import { ServiceDoneDialog } from "./ServiceDoneDialog";

const copy = {
  en: {
    how: "How often",
    last: "Last done",
    next: "Next",
    state: "Status",
    person: "Who does it",
    never: "Not written down yet",
    done: "Done",
    unknown:
      "When was it done last? Choose “Done” and enter that day: BlueDeck counts from there.",
  },
  tr: {
    how: "Ne sıklıkta",
    last: "En son",
    next: "Sıradaki",
    state: "Durum",
    person: "Kim yapacak",
    never: "Henüz girilmedi",
    done: "Yapıldı",
    unknown:
      "En son ne zaman yapıldı? “Yapıldı”ya dokunup o günü girin; BlueDeck oradan saymaya başlar.",
  },
} as const;

/** A planned service: how it stands, how it is done, and that it was done. */
export function ServiceWindow({
  help,
  service,
  machine,
  machineHref,
  onClose,
  onChanged,
}: {
  help: CareHelp;
  service: Service;
  machine: Equipment;
  /** Unless the page of the machine is open already. */
  machineHref?: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [step, setStep] = useState<"read" | "edit" | "done">("read");
  const today = localDay();
  const state = serviceState(service, machine.hours, today);

  if (step === "edit") {
    return (
      <ServiceDialog
        help={help}
        machine={machine}
        service={service}
        onClose={onClose}
        onSaved={onChanged}
        onDeleted={onChanged}
      />
    );
  }
  if (step === "done") {
    return (
      <ServiceDoneDialog
        yachtId={help.yachtId}
        machine={machine}
        service={service}
        onClose={onClose}
        onSaved={onChanged}
      />
    );
  }
  return (
    <RecordWindow
      title={serviceLabel(service.title, language)}
      description={
        machineHref ? (
          <Link href={machineHref}>{machine.name}</Link>
        ) : (
          machine.name
        )
      }
      facts={[
        {
          label: c.state,
          value: (
            <Pill tone={serviceTones[state]}>
              {dueText(service, machine.hours, state, language, today)}
            </Pill>
          ),
        },
        { label: c.how, value: intervalText(service, language) },
        {
          label: c.last,
          value:
            [
              formatDay(service.lastDoneOn, language),
              service.lastDoneHours === null
                ? ""
                : hoursText(service.lastDoneHours, language),
            ]
              .filter(Boolean)
              .join(" · ") || c.never,
        },
        {
          label: c.next,
          value: [
            formatDay(service.nextDueOn, language),
            service.nextDueHours === null
              ? ""
              : hoursText(service.nextDueHours, language),
          ]
            .filter(Boolean)
            .join(" · "),
        },
        { label: c.person, value: service.personName },
      ]}
      text={service.details}
      writer={service}
      action={
        <Button
          tone="primary"
          icon={CircleCheck}
          onClick={() => setStep("done")}
        >
          {c.done}
        </Button>
      }
      onEdit={() => setStep("edit")}
      onClose={onClose}
    >
      {state === "unknown" ? <p>{c.unknown}</p> : null}
    </RecordWindow>
  );
}
