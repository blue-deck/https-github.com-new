"use client";

import { X } from "lucide-react";
import { useId } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { IconButton } from "../../components/ui/Button";
import { Field, FieldPair } from "../../components/ui/Form";
import {
  crewProfileLimits,
  type ExperienceReference,
} from "../../lib/crewProfile";
import styles from "./profile.module.css";

const copy = {
  en: {
    title: (number: number) => `Reference ${number}`,
    remove: (number: number) => `Remove reference ${number}`,
    name: "Name",
    role: "Position",
    phone: "Phone",
    email: "E-mail",
    problems: {
      name: "Enter the name.",
      role: "Check the position.",
      phone: "Check the phone number.",
      email: "Check the e-mail address.",
    },
  },
  tr: {
    title: (number: number) => `${number}. referans`,
    remove: (number: number) => `${number}. referansı kaldır`,
    name: "Adı",
    role: "Görevi",
    phone: "Telefonu",
    email: "E-postası",
    problems: {
      name: "Adını yazın.",
      role: "Görevini kontrol edin.",
      phone: "Telefon numarasını kontrol edin.",
      email: "E-posta adresini kontrol edin.",
    },
  },
} as const;

const fields = [
  { name: "name", type: "text", longest: crewProfileLimits.name },
  { name: "role", type: "text", longest: crewProfileLimits.name },
  { name: "phone", type: "tel", longest: crewProfileLimits.phone },
  { name: "email", type: "email", longest: crewProfileLimits.email },
] as const;

/** Somebody who can tell about the work, and how to reach them. */
export function ReferenceFields({
  number,
  person,
  problem,
  disabled,
  onChange,
  onRemove,
}: {
  number: number;
  person: ExperienceReference;
  problem: (field: string) => string | undefined;
  disabled: boolean;
  onChange: (person: ExperienceReference) => void;
  onRemove: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const id = useId();
  return (
    <div className={styles.reference} role="group" aria-labelledby={id}>
      <div className={styles.referenceHead}>
        <h3 id={id}>{person.name.trim() || c.title(number)}</h3>
        <IconButton
          icon={X}
          label={c.remove(number)}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
      <FieldPair>
        {fields.map(({ name, type, longest }) => (
          <Field
            key={name}
            label={c[name]}
            optional={name !== "name"}
            error={problem(name) && c.problems[name]}
          >
            {(control) => (
              <input
                {...control}
                type={type}
                value={person[name]}
                maxLength={longest}
                disabled={disabled}
                autoComplete="off"
                onChange={(event) =>
                  onChange({ ...person, [name]: event.target.value })
                }
              />
            )}
          </Field>
        ))}
      </FieldPair>
    </div>
  );
}
