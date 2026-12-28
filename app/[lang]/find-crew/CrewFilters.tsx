"use client";

import Link from "next/link";
import { useState } from "react";
import { CountryField } from "../../components/CountryField";
import { crewAvailabilityLabel } from "../../components/crewProfileTexts";
import { useLanguage } from "../../components/LanguageProvider";
import { FilterDialog } from "../../components/search/SearchPage";
import { CardHint } from "../../components/ui/Card";
import { Choices } from "../../components/ui/Choices";
import { Field, FieldPair, Fields } from "../../components/ui/Form";
import {
  countryOptionFromCode,
  countryOptionFromNationalityValue,
  nationalityStorageValue,
} from "../../lib/countries";
import { crewDirectoryAvailabilityStatuses } from "../../lib/crewDiscovery";
import {
  crewExperienceTypes,
  crewGenderOptions,
  crewMaritalStatuses,
  crewYesNoOptions,
  defaultCrewSearchFilters,
  maximumCrewPositionSelections,
  personalCrewFilterKeys,
  type CrewSearchFilters,
} from "../../lib/crewSearch";
import { formatJobMinimumYachtExperience } from "../../lib/jobPosts";
import { publicJobSearchTaxonomy } from "../../lib/publicJobSearchConfig";
import { positionLabel } from "../../lib/yachtLabels";
import {
  crewProfileMarkLabel,
  crewProfileMarks,
  crewSearchPath,
  personalFilterLabel,
} from "./crewSearchTerms";

const copy = {
  en: {
    position: "Position",
    availability: "Can start",
    nationality: "Nationality",
    experience: "Experience, at least",
    where: "Gained",
    places: { any: "Anywhere", yacht: "On yachts", other: "In other work" },
    profile: "Profile",
    any: "Any",
    personal: {
      maritalStatus: "Marital status",
      gender: "Gender",
      smoker: "Smoking",
      visibleTattoos: "Tattoos",
    },
    fairness:
      "Use personal filters only where the work really needs it and the law allows it.",
    forHiring:
      "Captain and yacht accounts can also filter by gender, marital status, smoking and tattoos.",
    logIn: "Log in",
  },
  tr: {
    position: "Pozisyon",
    availability: "İşe başlayabilir",
    nationality: "Uyruk",
    experience: "Deneyim, en az",
    where: "Nerede",
    places: { any: "Fark etmez", yacht: "Yatta", other: "Yat dışında" },
    profile: "Profil",
    any: "Fark etmez",
    personal: {
      maritalStatus: "Medeni durum",
      gender: "Cinsiyet",
      smoker: "Sigara",
      visibleTattoos: "Dövme",
    },
    fairness:
      "Kişisel filtreleri yalnızca iş gerçekten gerektiriyorsa ve yasalar izin veriyorsa kullanın.",
    forHiring:
      "Kaptan ve yat hesapları cinsiyet, medeni durum, sigara ve dövmeye göre de filtreleyebilir.",
    logIn: "Giriş yap",
  },
};

const personalOptions: Record<
  (typeof personalCrewFilterKeys)[number],
  readonly string[]
> = {
  maritalStatus: crewMaritalStatuses,
  gender: crewGenderOptions,
  smoker: crewYesNoOptions,
  visibleTattoos: crewYesNoOptions,
};

const leastExperiences = [
  "0_6_months",
  "1_year",
  "2_years",
  "3_years",
  "5_plus_years",
  "10_plus_years",
  "15_plus_years",
  "20_plus_years",
] as const satisfies readonly CrewSearchFilters["minimumExperience"][];

/** Everything a profile can be searched by, besides words. */
export function CrewFilters({
  filters,
  personal,
  signedOut = false,
  onApply,
  onClose,
}: {
  filters: CrewSearchFilters;
  /** Whether this account may filter by personal details. */
  personal: boolean;
  signedOut?: boolean;
  onApply: (filters: CrewSearchFilters) => void;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [draft, setDraft] = useState(filters);
  const change = (update: Partial<CrewSearchFilters>) =>
    setDraft((current) => ({ ...current, ...update }));

  return (
    <FilterDialog
      onClear={() =>
        setDraft({ ...defaultCrewSearchFilters, query: filters.query })
      }
      onApply={() => onApply(draft)}
      onClose={onClose}
    >
      <Fields>
        <Choices
          label={c.position}
          options={publicJobSearchTaxonomy.positions.map((value) => ({
            value: value as string,
            label: positionLabel(value, language),
          }))}
          value={draft.positions}
          maximum={maximumCrewPositionSelections}
          onChange={(positions) => change({ positions })}
        />
        <FieldPair>
          <Field label={c.availability}>
            {(control) => (
              <select
                {...control}
                value={draft.availability}
                onChange={(event) =>
                  change({ availability: event.target.value })
                }
              >
                <option value="">{c.any}</option>
                {crewDirectoryAvailabilityStatuses.map((value) => (
                  <option key={value} value={value}>
                    {crewAvailabilityLabel(value, language)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={c.nationality}>
            {(control) => (
              <CountryField
                control={control}
                value={
                  countryOptionFromNationalityValue(draft.nationality)?.code ||
                  ""
                }
                onChange={(code) => {
                  const country = countryOptionFromCode(code);
                  change({
                    nationality: country
                      ? nationalityStorageValue(country)
                      : "",
                  });
                }}
              />
            )}
          </Field>
        </FieldPair>
        <FieldPair>
          <Field label={c.experience}>
            {(control) => (
              <select
                {...control}
                value={draft.minimumExperience ?? ""}
                onChange={(event) =>
                  change({
                    minimumExperience: (event.target.value ||
                      null) as CrewSearchFilters["minimumExperience"],
                  })
                }
              >
                <option value="">{c.any}</option>
                {leastExperiences.map((value) => (
                  <option key={value} value={value}>
                    {formatJobMinimumYachtExperience(value, language)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={c.where}>
            {(control) => (
              <select
                {...control}
                value={draft.experienceType}
                onChange={(event) =>
                  change({
                    experienceType: event.target
                      .value as CrewSearchFilters["experienceType"],
                  })
                }
              >
                {crewExperienceTypes.map((value) => (
                  <option key={value} value={value}>
                    {c.places[value]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </FieldPair>
        <Choices
          label={c.profile}
          options={crewProfileMarks.map((value) => ({
            value,
            label: crewProfileMarkLabel(value, language),
          }))}
          value={crewProfileMarks.filter((mark) => draft[mark])}
          onChange={(chosen) =>
            change(
              Object.fromEntries(
                crewProfileMarks.map((mark) => [mark, chosen.includes(mark)]),
              ),
            )
          }
        />
        {personal ? (
          <FieldPair>
            {personalCrewFilterKeys.map((key) => (
              <Field key={key} label={c.personal[key]}>
                {(control) => (
                  <select
                    {...control}
                    value={draft[key]}
                    onChange={(event) => change({ [key]: event.target.value })}
                  >
                    <option value="">{c.any}</option>
                    {personalOptions[key].map((value) => (
                      <option key={value} value={value}>
                        {personalFilterLabel(key, value, language)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            ))}
          </FieldPair>
        ) : null}
        <CardHint>
          {personal ? c.fairness : c.forHiring}{" "}
          {signedOut ? (
            <Link
              href={`/login?next=${encodeURIComponent(crewSearchPath(filters))}`}
            >
              {c.logIn}
            </Link>
          ) : null}
        </CardHint>
      </Fields>
    </FilterDialog>
  );
}
