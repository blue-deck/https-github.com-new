"use client";

import { TriangleAlert, Wrench } from "lucide-react";
import { formatShortDay } from "../lib/dates";
import { localDay } from "../lib/checklists";
import { priorityLabels, statusLabels } from "../lib/workLabels";
import { placeLabel } from "../lib/yachtPlaces";
import { isWorkLate, type WorkOrder } from "../lib/yachtWork";
import { useLanguage } from "./LanguageProvider";
import { Pill, Row, type Tone } from "./ui/Card";

/** One defect or work in a list. */
export function WorkRow({
  work,
  href,
  lead,
}: {
  work: WorkOrder;
  href: string;
  /** What stands in front of everything else, such as the yacht. */
  lead?: string;
}) {
  const { language } = useLanguage();
  const { status, priority } = work;
  const late = isWorkLate(work);
  const tone: Tone | undefined =
    status === "done"
      ? "success"
      : priority === "urgent" || late
        ? "danger"
        : priority === "high"
          ? "warning"
          : undefined;
  return (
    <Row
      href={href}
      icon={work.kind === "defect" ? TriangleAlert : Wrench}
      photo={work.photo}
      tone={tone}
      title={work.title}
      detail={[
        lead,
        `#${work.number}`,
        placeLabel(work.place, language),
        work.personName,
        status === "done" ? formatShortDay(work.doneAt, language) : "",
      ]
        .filter(Boolean)
        .join(" · ")}
      trailing={
        status === "done" ? null : (
          <>
            {priority === "urgent" ? (
              <Pill tone="danger">{priorityLabels.urgent[language]}</Pill>
            ) : null}
            {status === "open" ? null : (
              <Pill tone={status === "waiting" ? "warning" : "info"}>
                {statusLabels[status][language]}
              </Pill>
            )}
            <WorkDue work={work} />
          </>
        )
      }
    />
  );
}

/** When it has to be done; it speaks up when that is near. */
export function WorkDue({
  work,
}: {
  work: Pick<WorkOrder, "status" | "dueDate">;
}) {
  const tr = useLanguage().language === "tr";
  const { dueDate } = work;
  if (!dueDate || work.status === "done") return null;
  const day = formatShortDay(dueDate, tr ? "tr" : "en");
  if (isWorkLate(work)) {
    return (
      <Pill tone="danger">{tr ? `Gecikti · ${day}` : `Late · ${day}`}</Pill>
    );
  }
  return dueDate === localDay() ? (
    <Pill tone="warning">{tr ? "Bugün" : "Today"}</Pill>
  ) : (
    <Pill>{day}</Pill>
  );
}
