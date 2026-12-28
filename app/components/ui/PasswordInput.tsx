"use client";

import { Check, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import {
  meetsPasswordRule,
  passwordRules,
  type PasswordRule,
} from "../../lib/passwordRules";
import { useLanguage } from "../LanguageProvider";
import type { FieldControl } from "./Form";
import styles from "./ui.module.css";

/**
 * A password that can be shown while it is typed. Use it in a <Field>. Without
 * a `value` the form it belongs to reads it by its `name`.
 */
export function PasswordInput({
  control,
  name,
  value,
  autoComplete,
  autoFocus,
  onChange,
}: {
  control: FieldControl;
  name?: string;
  value?: string;
  autoComplete: "current-password" | "new-password";
  autoFocus?: boolean;
  onChange?: (value: string) => void;
}) {
  const { language } = useLanguage();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  const label =
    language === "tr"
      ? visible
        ? "Şifreyi gizle"
        : "Şifreyi göster"
      : visible
        ? "Hide password"
        : "Show password";
  return (
    <span className={styles.password}>
      <input
        {...control}
        name={name}
        type={visible ? "text" : "password"}
        data-autofocus={autoFocus || undefined}
        value={value}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        onChange={onChange && ((event) => onChange(event.target.value))}
      />
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => setVisible(!visible)}
      >
        <Icon size={19} aria-hidden />
      </button>
    </span>
  );
}

const ruleTexts: Record<"en" | "tr", Record<PasswordRule, string>> = {
  en: {
    length: "8 to 72 characters",
    letters: "Upper and lower case letters",
    digit: "A number",
    symbol: "A symbol such as ! or ?",
  },
  tr: {
    length: "8–72 karakter",
    letters: "Büyük ve küçük harf",
    digit: "Bir rakam",
    symbol: "! veya ? gibi bir işaret",
  },
};

/** What a new password needs, ticked off while it is typed. */
export function PasswordRules({ password }: { password: string }) {
  const { language } = useLanguage();
  const tr = language === "tr";
  return (
    <ul
      className={styles.passwordRules}
      aria-label={tr ? "Şifrede olması gerekenler" : "What a password needs"}
    >
      {passwordRules.map((rule) => {
        const met = meetsPasswordRule(password, rule);
        return (
          <li key={rule} data-met={met}>
            <Check size={15} strokeWidth={2.6} aria-hidden />
            {ruleTexts[language][rule]}
            {met ? (
              <span className={styles.srOnly}>{tr ? "(tamam)" : "(done)"}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
