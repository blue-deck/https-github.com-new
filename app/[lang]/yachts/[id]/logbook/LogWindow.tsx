"use client";

import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { RecordPhotos } from "../../../../components/RecordPhotos";
import { RecordWindow } from "../../../../components/RecordWindow";
import { hoursText } from "../../../../lib/careTexts";
import { formatDay } from "../../../../lib/dates";
import {
  durationText,
  litresText,
  logKindLabels,
  logTitle,
  milesText,
  timesText,
  weatherText,
} from "../../../../lib/logTexts";
import {
  minutesUnderway,
  type LogEntry,
  type YachtLog,
} from "../../../../lib/yachtLog";
import { LogDialog } from "./LogDialog";

const copy = {
  en: {
    day: "Date",
    times: "Time",
    distance: "Distance",
    duration: "Under way",
    people: "People on board",
    weather: "Weather",
    fuel: "Fuel",
    water: "Water",
    where: "Where",
    takingPart: "Took part",
    former: "a former member",
  },
  tr: {
    day: "Tarih",
    times: "Saat",
    distance: "Mesafe",
    duration: "Süre",
    people: "Yattaki kişi sayısı",
    weather: "Hava",
    fuel: "Yakıt",
    water: "Su",
    where: "Nerede",
    takingPart: "Katılanlar",
    former: "eski bir üye",
  },
} as const;

/** One entry of the logbook. */
export function LogWindow({
  data,
  entry,
  onClose,
  onChanged,
}: {
  data: YachtLog;
  entry: LogEntry;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <LogDialog
        data={data}
        entry={entry}
        onClose={onClose}
        onSaved={onChanged}
      />
    );
  }
  const written = entry.kind === "note" || entry.kind === "incident";
  const minutes = entry.kind === "voyage" ? minutesUnderway(entry) : null;
  return (
    <RecordWindow
      title={
        written
          ? logKindLabels[entry.kind][language]
          : logTitle(entry, language)
      }
      description={written ? undefined : logKindLabels[entry.kind][language]}
      facts={[
        { label: c.day, value: formatDay(entry.day, language) },
        { label: c.times, value: timesText(entry, language) },
        {
          label: c.duration,
          value: minutes ? durationText(minutes, language) : "",
        },
        {
          label: c.distance,
          value: entry.distance ? milesText(entry.distance, language) : "",
        },
        {
          label: c.fuel,
          value: entry.fuel ? litresText(entry.fuel, language) : "",
        },
        {
          label: c.water,
          value: entry.water ? litresText(entry.water, language) : "",
        },
        entry.kind === "voyage"
          ? null
          : { label: c.where, value: entry.toPlace },
        { label: c.people, value: entry.people },
        { label: c.weather, value: weatherText(entry, language) },
        ...entry.engineHours.map(({ name, hours }) => ({
          label: name,
          value: hoursText(hours, language),
        })),
        {
          label: c.takingPart,
          value: entry.takingPart
            .map(({ name }) => name || c.former)
            .join(", "),
        },
      ]}
      text={entry.details}
      writer={entry}
      onEdit={() => setEditing(true)}
      onClose={onClose}
    >
      <RecordPhotos
        yachtId={data.yacht.id}
        owner={{ kind: "log", id: entry.id }}
        photos={entry.photos}
        inWindow
        onChanged={onChanged}
      />
    </RecordWindow>
  );
}
