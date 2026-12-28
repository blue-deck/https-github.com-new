"use client";

import { FormDialog } from "../../components/FormDialog";
import {
  crewChoiceLabel,
  crewProfileTexts,
} from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { Choices } from "../../components/ui/Choices";
import { crewProfileLimits, type CrewProfile } from "../../lib/crewProfile";
import { jobCharacteristicOptions, jobSkillOptions } from "../../lib/jobPosts";
import { changeOwnProfile } from "../../lib/ownProfile";

const copy = {
  en: {
    title: "Skills and strengths",
    most: (count: number) => `Choose up to ${count}.`,
    saved: "Your skills were saved.",
  },
  tr: {
    title: "Beceriler ve güçlü yönler",
    most: (count: number) => `En fazla ${count} tane seçin.`,
    saved: "Becerileriniz kaydedildi.",
  },
} as const;

/** What somebody is good at. */
export function SkillsDialog({
  profile,
  onClose,
}: {
  profile: CrewProfile;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const labels = crewProfileTexts[language];
  const choices = (words: readonly string[]) =>
    words.map((word) => ({
      value: word,
      label: crewChoiceLabel(word, language),
    }));
  return (
    <FormDialog
      title={c.title}
      start={{ skills: profile.skills, strengths: profile.strengths }}
      send={(_, changed) =>
        changeOwnProfile({ method: "PATCH", body: changed })
      }
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, disabled }) => (
        <>
          <Choices
            open
            label={labels.skills}
            hint={c.most(crewProfileLimits.skills)}
            options={choices(jobSkillOptions)}
            value={form.skills}
            maximum={crewProfileLimits.skills}
            disabled={disabled}
            onChange={(skills) => set("skills", skills)}
          />
          <Choices
            open
            label={labels.characteristics}
            hint={c.most(crewProfileLimits.strengths)}
            options={choices(jobCharacteristicOptions)}
            value={form.strengths}
            maximum={crewProfileLimits.strengths}
            disabled={disabled}
            onChange={(strengths) => set("strengths", strengths)}
          />
        </>
      )}
    </FormDialog>
  );
}
