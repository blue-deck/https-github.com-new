"use client";

import { FormDialog } from "../../components/FormDialog";
import {
  crewChoiceLabel,
  crewProfileTexts,
} from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { Choices } from "../../components/ui/Choices";
import {
  crewEmploymentTypes,
  crewPreferredLocations,
} from "../../lib/crewDiscovery";
import {
  crewProfileLimits,
  crewWorkPreferences,
  type CrewProfile,
} from "../../lib/crewProfile";
import { changeOwnProfile } from "../../lib/ownProfile";
import { positionLabel } from "../../lib/yachtLabels";
import { positionTitles } from "../../lib/yachtOperations";

const copy = {
  en: {
    title: "The job I am looking for",
    positions: "Positions",
    most: `Choose up to ${crewProfileLimits.seekingPositions}.`,
    regions: "Regions",
    yachts: "Yachts",
    saved: "Your wishes were saved.",
  },
  tr: {
    title: "Aradığım iş",
    positions: "Pozisyonlar",
    most: `En fazla ${crewProfileLimits.seekingPositions} tane seçin.`,
    regions: "Bölgeler",
    yachts: "Yatlar",
    saved: "Tercihleriniz kaydedildi.",
  },
} as const;

/** What kind of work somebody would like to have next. */
export function WishesDialog({
  profile,
  onClose,
}: {
  profile: CrewProfile;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const choices = (words: readonly string[]) =>
    words.map((word) => ({
      value: word,
      label: crewChoiceLabel(word, language),
    }));
  return (
    <FormDialog
      title={c.title}
      start={{
        seekingPositions: profile.seekingPositions,
        employmentTypes: profile.employmentTypes,
        preferredRegions: profile.preferredRegions,
        workPreferences: profile.workPreferences,
      }}
      send={(_, changed) =>
        changeOwnProfile({ method: "PATCH", body: changed })
      }
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, disabled }) => (
        <>
          <Choices
            label={c.positions}
            hint={c.most}
            options={positionTitles.map((position) => ({
              value: position,
              label: positionLabel(position, language),
            }))}
            value={form.seekingPositions}
            maximum={crewProfileLimits.seekingPositions}
            disabled={disabled}
            onChange={(positions) => set("seekingPositions", positions)}
          />
          <Choices
            label={crewProfileTexts[language].employmentTypes}
            options={choices(crewEmploymentTypes)}
            value={form.employmentTypes}
            disabled={disabled}
            onChange={(types) => set("employmentTypes", types)}
          />
          <Choices
            label={c.yachts}
            options={choices(crewWorkPreferences)}
            value={form.workPreferences}
            disabled={disabled}
            onChange={(yachts) => set("workPreferences", yachts)}
          />
          <Choices
            label={c.regions}
            options={choices(crewPreferredLocations)}
            value={form.preferredRegions}
            disabled={disabled}
            onChange={(regions) => set("preferredRegions", regions)}
          />
        </>
      )}
    </FormDialog>
  );
}
