"use client";

import { FormDialog, textsFor } from "../../components/FormDialog";
import { crewProfileTexts } from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { Field, FieldPair } from "../../components/ui/Form";
import type { CrewProfile } from "../../lib/crewProfile";
import { checkCrewProfile } from "../../lib/crewProfileRequest";
import {
  crewGenderOptions,
  crewMaritalStatuses,
  crewYesNoOptions,
} from "../../lib/crewSearch";
import { changeOwnProfile } from "../../lib/ownProfile";
import { WordSelect } from "./WordSelect";

const copy = {
  en: {
    dateOfBirth: "Date of birth",
    heightCm: "Height (cm)",
    weightKg: "Weight (kg)",
    saved: "Your details were saved.",
    problems: {
      dateOfBirth: "Check the date.",
      heightCm: "Enter a number from 100 to 250.",
      weightKg: "Enter a number from 30 to 300.",
    },
  },
  tr: {
    dateOfBirth: "Doğum tarihi",
    heightCm: "Boy (cm)",
    weightKg: "Kilo (kg)",
    saved: "Bilgileriniz kaydedildi.",
    problems: {
      dateOfBirth: "Tarihi kontrol edin.",
      heightCm: "100 ile 250 arasında bir sayı yazın.",
      weightKg: "30 ile 300 arasında bir sayı yazın.",
    },
  },
} as const;

/** An empty field is a detail nobody has to give. */
const numberIn = (text: string) => (text.trim() ? Number(text) : null);

/** What captains ask about, beside the work. */
export function PersonalDialog({
  profile,
  onClose,
}: {
  profile: CrewProfile;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const labels = crewProfileTexts[language];
  return (
    <FormDialog
      title={labels.personalDetails}
      start={{
        dateOfBirth: profile.dateOfBirth,
        gender: profile.gender,
        maritalStatus: profile.maritalStatus,
        heightCm: String(profile.heightCm ?? ""),
        weightKg: String(profile.weightKg ?? ""),
        smoker: profile.smoker,
        visibleTattoos: profile.visibleTattoos,
      }}
      check={(form) =>
        textsFor(
          checkCrewProfile({
            ...form,
            heightCm: numberIn(form.heightCm),
            weightKg: numberIn(form.weightKg),
          }).problems,
          c.problems,
        )
      }
      send={(_, { heightCm, weightKg, ...changed }) =>
        changeOwnProfile({
          method: "PATCH",
          body: {
            ...changed,
            ...(heightCm === undefined ? {} : { heightCm: numberIn(heightCm) }),
            ...(weightKg === undefined ? {} : { weightKg: numberIn(weightKg) }),
          },
        })
      }
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => {
        const number = (field: "heightCm" | "weightKg") => (
          <Field label={c[field]} error={problem(field)}>
            {(control) => (
              <input
                {...control}
                inputMode="numeric"
                value={form[field]}
                maxLength={3}
                disabled={disabled}
                autoComplete="off"
                onChange={(event) => set(field, event.target.value)}
              />
            )}
          </Field>
        );
        const word = (
          field: "gender" | "maritalStatus" | "smoker" | "visibleTattoos",
          words: readonly string[],
        ) => (
          <Field label={labels[field]}>
            {(control) => (
              <WordSelect
                control={control}
                words={words}
                value={form[field]}
                disabled={disabled}
                onChange={(value) => set(field, value)}
              />
            )}
          </Field>
        );
        return (
          <>
            <Field label={c.dateOfBirth} error={problem("dateOfBirth")}>
              {(control) => (
                <input
                  {...control}
                  type="date"
                  value={form.dateOfBirth}
                  disabled={disabled}
                  autoComplete="bday"
                  onChange={(event) => set("dateOfBirth", event.target.value)}
                />
              )}
            </Field>
            <FieldPair>
              {word("gender", crewGenderOptions)}
              {word("maritalStatus", crewMaritalStatuses)}
              {number("heightCm")}
              {number("weightKg")}
              {word("smoker", crewYesNoOptions)}
              {word("visibleTattoos", crewYesNoOptions)}
            </FieldPair>
          </>
        );
      }}
    </FormDialog>
  );
}
