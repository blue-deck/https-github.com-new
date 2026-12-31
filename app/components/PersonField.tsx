"use client";

import { positionLabel } from "../lib/yachtLabels";
import { useLanguage } from "./LanguageProvider";
import { Field } from "./ui/Form";

const copy = {
  en: {
    person: "Who does it?",
    nobody: "Nobody yet",
    me: (name: string) => `${name} (me)`,
  },
  tr: {
    person: "Kim yapacak?",
    nobody: "Henüz kimse",
    me: (name: string) => `${name} (ben)`,
  },
} as const;

/** Somebody on board, by the crew profile; empty is nobody. */
export function PersonField({
  value,
  people,
  me,
  disabled,
  onChange,
}: {
  value: string;
  people: ReadonlyArray<{ profileId: string; name: string; position: string }>;
  me: string;
  disabled?: boolean;
  onChange: (profileId: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  if (!people.length) return null;
  return (
    <Field label={c.person} optional>
      {(control) => (
        <select
          {...control}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{c.nobody}</option>
          {people.map(({ profileId, name, position }) => (
            <option key={profileId} value={profileId}>
              {profileId === me
                ? c.me(name)
                : [name, positionLabel(position, language)]
                    .filter(Boolean)
                    .join(", ")}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
