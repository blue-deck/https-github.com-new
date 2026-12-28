"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAccountAccess } from "../../lib/accountAccess";
import { useLanguage } from "../LanguageProvider";
import { useEarlyForm } from "../signin/useEarlyForm";
import { areas } from "../site/areas";
import { Button } from "../ui/Button";
import { SearchInput, Segments } from "../ui/Form";
import styles from "./home.module.css";

const copy = {
  en: {
    label: "What are you looking for?",
    jobs: { name: "Find a job", field: "Position or place" },
    crew: { name: "Find crew", field: "Position or skill" },
    search: "Search",
  },
  tr: {
    label: "Ne arıyorsunuz?",
    jobs: { name: "İş bul", field: "Pozisyon veya yer" },
    crew: { name: "Mürettebat bul", field: "Pozisyon veya beceri" },
    search: "Ara",
  },
};

/** The quick way in: one word for the list of jobs or the list of crew. */
export function HomeSearch() {
  const c = copy[useLanguage().language];
  const router = useRouter();
  const { capabilities } = useAccountAccess();
  const [chosen, setChosen] = useState<"jobs" | "crew" | null>(null);
  const [text, setText] = useState("");
  const earlyForm = useEarlyForm((typed) => setText(`${typed.get("q") ?? ""}`));

  // Owners and management companies hire; everybody else also looks for work.
  const onlyHires = capabilities?.canPostJobs && !capabilities.canApplyToJobs;
  const wanted = chosen ?? (onlyHires ? "crew" : "jobs");
  const list = areas[wanted].href;

  return (
    <form
      {...earlyForm}
      method="get"
      action={list}
      role="search"
      aria-label={c.label}
      className={styles.search}
      onSubmit={(event) => {
        event.preventDefault();
        const word = text.trim();
        router.push(
          word ? `${list}?${new URLSearchParams({ q: word })}` : list,
        );
      }}
    >
      <Segments
        label={c.label}
        value={wanted}
        onChange={setChosen}
        options={(["jobs", "crew"] as const).map((value) => ({
          value,
          label: c[value].name,
        }))}
      />
      <div className={styles.field}>
        <SearchInput
          name="q"
          label={c[wanted].field}
          value={text}
          onChange={setText}
        />
        <Button type="submit" tone="primary">
          {c.search}
        </Button>
      </div>
    </form>
  );
}
