"use client";

import { X } from "lucide-react";
import { FormDialog } from "../../components/FormDialog";
import { useLanguage } from "../../components/LanguageProvider";
import { IconButton } from "../../components/ui/Button";
import { Field } from "../../components/ui/Form";
import {
  crewLanguageLevels,
  crewLanguageOptions,
  crewProfileLimits,
  type CrewProfile,
} from "../../lib/crewProfile";
import { translatePhrase } from "../../lib/i18n";
import { changeOwnProfile } from "../../lib/ownProfile";
import styles from "./profile.module.css";
import { WordSelect } from "./WordSelect";

const copy = {
  en: {
    title: "Languages",
    text: "Choose a language, then say how well you speak it.",
    add: "Add a language",
    addAnother: "Add another language",
    select: "Select",
    remove: (name: string) => `Remove ${name}`,
    levelMissing: "How well do you speak it?",
    saved: "Your languages were saved.",
  },
  tr: {
    title: "Diller",
    text: "Bir dil seçin, sonra ne kadar iyi konuştuğunuzu belirtin.",
    add: "Dil ekleyin",
    addAnother: "Başka bir dil ekleyin",
    select: "Seçin",
    remove: (name: string) => `Kaldır: ${name}`,
    levelMissing: "Bu dili ne kadar iyi konuşuyorsunuz?",
    saved: "Dilleriniz kaydedildi.",
  },
} as const;

/** The languages somebody speaks, and how well. */
export function LanguagesDialog({
  profile,
  onClose,
}: {
  profile: CrewProfile;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const nameOf = (name: string) => translatePhrase(name, language);
  return (
    <FormDialog
      title={c.title}
      description={c.text}
      start={{ languages: profile.languages }}
      check={(form) =>
        Object.fromEntries(
          form.languages
            .filter(({ level }) => !level)
            .map(({ name }) => [name, c.levelMissing]),
        )
      }
      send={(form) => changeOwnProfile({ method: "PATCH", body: form })}
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => {
        const left = crewLanguageOptions
          .filter((name) => !form.languages.some((item) => item.name === name))
          .map((name) => ({ name, label: nameOf(name) }))
          .sort((one, other) => one.label.localeCompare(other.label, language));
        return (
          <>
            {form.languages.map(({ name, level }) => (
              <div key={name} className={styles.withRemoval}>
                <Field label={nameOf(name)} error={problem(name)}>
                  {(control) => (
                    <WordSelect
                      required
                      control={control}
                      words={crewLanguageLevels}
                      value={level}
                      disabled={disabled}
                      onChange={(chosen) =>
                        set(
                          "languages",
                          form.languages.map((item) =>
                            item.name === name ? { name, level: chosen } : item,
                          ),
                        )
                      }
                    />
                  )}
                </Field>
                <IconButton
                  icon={X}
                  label={c.remove(nameOf(name))}
                  disabled={disabled}
                  onClick={() =>
                    set(
                      "languages",
                      form.languages.filter((item) => item.name !== name),
                    )
                  }
                />
              </div>
            ))}
            {form.languages.length < crewProfileLimits.languages ? (
              <Field label={form.languages.length ? c.addAnother : c.add}>
                {(control) => (
                  <select
                    {...control}
                    value=""
                    disabled={disabled}
                    onChange={(event) =>
                      set("languages", [
                        ...form.languages,
                        { name: event.target.value, level: "" },
                      ])
                    }
                  >
                    <option value="" disabled>
                      {c.select}
                    </option>
                    {left.map(({ name, label }) => (
                      <option key={name} value={name}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            ) : null}
          </>
        );
      }}
    </FormDialog>
  );
}
