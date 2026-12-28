"use client";

import { FormDialog, textsFor } from "../../components/FormDialog";
import { useLanguage } from "../../components/LanguageProvider";
import { Field } from "../../components/ui/Form";
import { crewProfileLimits, type CrewProfile } from "../../lib/crewProfile";
import { checkCrewProfile } from "../../lib/crewProfileRequest";
import { changeOwnProfile } from "../../lib/ownProfile";

const longest = crewProfileLimits.about;

const copy = {
  en: {
    title: "About me",
    label: "A few sentences about you",
    hint: "What you do, for how long, and what kind of crew you are looking for.",
    length: (length: number) => `${length} of ${longest} characters`,
    saved: "Your text was saved.",
    problems: { about: `Write no more than ${longest} characters.` },
  },
  tr: {
    title: "Hakkımda",
    label: "Kendinizi birkaç cümleyle anlatın",
    hint: "Ne yaptığınızı, ne kadar zamandır çalıştığınızı ve nasıl bir ekip aradığınızı yazın.",
    length: (length: number) => `${length} / ${longest} karakter`,
    saved: "Yazınız kaydedildi.",
    problems: { about: `En fazla ${longest} karakter yazın.` },
  },
} as const;

/** What somebody says about themselves. */
export function AboutDialog({
  profile,
  onClose,
}: {
  profile: CrewProfile;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <FormDialog
      title={c.title}
      start={{ about: profile.about }}
      check={(form) => textsFor(checkCrewProfile(form).problems, c.problems)}
      send={(form) => changeOwnProfile({ method: "PATCH", body: form })}
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => (
        <Field
          label={c.label}
          hint={form.about ? c.length(form.about.length) : c.hint}
          error={problem("about")}
        >
          {(control) => (
            <textarea
              {...control}
              data-autofocus
              rows={7}
              value={form.about}
              maxLength={longest}
              disabled={disabled}
              onChange={(event) => set("about", event.target.value)}
            />
          )}
        </Field>
      )}
    </FormDialog>
  );
}
