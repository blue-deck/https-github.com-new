"use client";

import { useSyncExternalStore } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { formatDay, formatNearDay } from "../../lib/dates";

const isDate = (day: string) => /\d/.test(day);
const posted = {
  en: (day: string) =>
    `Posted ${isDate(day) ? day : day.toLocaleLowerCase("en")}`,
  tr: (day: string) => (isDate(day) ? `Yayın: ${day}` : `${day} yayınlandı`),
};

/** "Today" depends on where somebody is, which only their browser knows. */
export function PostedDay({ moment }: { moment: string }) {
  const { language } = useLanguage();
  const day = useSyncExternalStore(
    nothingToFollow,
    () => formatNearDay(moment, language),
    () => formatDay(moment.slice(0, 10), language),
  );
  return <span>{posted[language](day)}</span>;
}

const nothingToFollow = () => () => undefined;
