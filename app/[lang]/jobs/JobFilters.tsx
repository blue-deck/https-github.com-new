"use client";

import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { LocationField } from "../../components/LocationField";
import { FilterDialog } from "../../components/search/SearchPage";
import { Choices } from "../../components/ui/Choices";
import {
  Field,
  FieldGroup,
  Fields,
  InputGroup,
  Segments,
} from "../../components/ui/Form";
import { RangeField } from "../../components/ui/RangeField";
import {
  countryWithFlag,
  nationalityOptionsForLanguage,
} from "../../lib/countries";
import {
  formatJobEmploymentType,
  formatJobSalaryAmountInput,
  formatJobSalaryCurrencyOption,
  formatJobSalaryPeriod,
  formatJobYachtProgram,
  formatJobYachtType,
  isJobTeamCouple,
  normalizeJobSalaryAmountInput,
  parseJobSalaryAmountInput,
} from "../../lib/jobPosts";
import {
  createDefaultPublicJobSearchFilters,
  publicJobCrewSizeSlider,
  publicJobYachtLengthSlider,
  type PublicJobSearchFilters,
} from "../../lib/publicJobSearch";
import { publicJobSearchTaxonomy } from "../../lib/publicJobSearchConfig";
import { departmentLabel, positionLabel } from "../../lib/yachtLabels";

const copy = {
  en: {
    position: "Position",
    location: "Location",
    employmentType: "Employment type",
    salary: "Salary, at least",
    currency: "Currency",
    period: "Paid per",
    department: "Department",
    people: "Who is wanted",
    any: "Any",
    single: "One person",
    team: "Couple or team",
    yachtType: "Yacht type",
    program: "Use of the yacht",
    length: "Yacht length",
    crewSize: "Crew on board",
    flag: "Flag of the yacht",
  },
  tr: {
    position: "Pozisyon",
    location: "Yer",
    employmentType: "Çalışma türü",
    salary: "Maaş, en az",
    currency: "Para birimi",
    period: "Ödeme dönemi",
    department: "Departman",
    people: "Aranan kişi",
    any: "Fark etmez",
    single: "Tek kişi",
    team: "Çift veya ekip",
    yachtType: "Yat türü",
    program: "Yatın kullanımı",
    length: "Yat boyu",
    crewSize: "Mürettebat sayısı",
    flag: "Yatın bayrağı",
  },
};

const lists = publicJobSearchTaxonomy;

/** Everything a job post can be searched by, besides words. */
export function JobFilters({
  filters,
  onApply,
  onClose,
}: {
  filters: PublicJobSearchFilters;
  onApply: (filters: PublicJobSearchFilters) => void;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [draft, setDraft] = useState(filters);
  const change = (update: Partial<PublicJobSearchFilters>) =>
    setDraft((current) => ({ ...current, ...update }));

  function apply() {
    const paid = draft.salaryMin !== null || draft.salaryMax !== null;
    onApply({
      ...draft,
      location: draft.location.trim(),
      // An amount means nothing without its currency and period. Without an
      // amount they only stay while the list is in the order of salaries.
      ...(paid || draft.sort.startsWith("salary_")
        ? {
            salaryCurrency: draft.salaryCurrency ?? "EUR",
            salaryPeriod: draft.salaryPeriod ?? "month",
          }
        : { salaryCurrency: null, salaryPeriod: null }),
    });
  }

  return (
    <FilterDialog
      onClear={() =>
        setDraft({
          ...createDefaultPublicJobSearchFilters(),
          query: filters.query,
          sort: filters.sort,
        })
      }
      onApply={apply}
      onClose={onClose}
    >
      <Fields>
        <Choices
          label={c.position}
          options={lists.positions.map((value) => ({
            value: value as string,
            label: positionLabel(value, language),
          }))}
          value={draft.positions}
          maximum={12}
          onChange={(positions) => change({ positions })}
        />
        <Field label={c.location}>
          {(control) => (
            <LocationField
              control={control}
              value={draft.location}
              onChange={(location) => change({ location })}
            />
          )}
        </Field>
        <Choices
          label={c.employmentType}
          options={lists.employmentTypes.map((value) => ({
            value,
            label: formatJobEmploymentType(value, language),
          }))}
          value={draft.employmentTypes}
          onChange={(employmentTypes) => change({ employmentTypes })}
        />
        <Field label={c.salary}>
          {(control) => (
            <InputGroup parts={3}>
              <input
                {...control}
                inputMode="numeric"
                autoComplete="off"
                value={formatJobSalaryAmountInput(draft.salaryMin, language)}
                onChange={(event) =>
                  change({
                    salaryMin: parseJobSalaryAmountInput(
                      normalizeJobSalaryAmountInput(event.target.value),
                    ),
                    salaryMax: null,
                  })
                }
              />
              <select
                aria-label={c.currency}
                value={draft.salaryCurrency ?? "EUR"}
                onChange={(event) =>
                  change({
                    salaryCurrency: event.target
                      .value as PublicJobSearchFilters["salaryCurrency"],
                  })
                }
              >
                {lists.salaryCurrencies.map((value) => (
                  <option key={value} value={value}>
                    {formatJobSalaryCurrencyOption(value)}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.period}
                value={draft.salaryPeriod ?? "month"}
                onChange={(event) =>
                  change({
                    salaryPeriod: event.target
                      .value as PublicJobSearchFilters["salaryPeriod"],
                  })
                }
              >
                {lists.salaryPeriods.map((value) => (
                  <option key={value} value={value}>
                    {formatJobSalaryPeriod(value, language)}
                  </option>
                ))}
              </select>
            </InputGroup>
          )}
        </Field>
        <FieldGroup label={c.people}>
          <Segments
            label={c.people}
            options={[
              { value: "any", label: c.any },
              { value: "single", label: c.single },
              { value: "team", label: c.team },
            ]}
            value={
              draft.candidateTypes.length === 0
                ? "any"
                : draft.candidateTypes.some(isJobTeamCouple)
                  ? "team"
                  : "single"
            }
            onChange={(value) =>
              change({
                candidateTypes:
                  value === "team"
                    ? ["team", "couple"]
                    : value === "single"
                      ? ["individual"]
                      : [],
              })
            }
          />
        </FieldGroup>
        <Choices
          label={c.department}
          options={lists.departments.map((value) => ({
            value: value as string,
            label: departmentLabel(value, language),
          }))}
          value={draft.departments}
          onChange={(departments) => change({ departments })}
        />
        <Choices
          label={c.yachtType}
          options={lists.yachtTypes.map((value) => ({
            value,
            label: formatJobYachtType(value, language),
          }))}
          value={draft.yachtTypes}
          onChange={(yachtTypes) => change({ yachtTypes })}
        />
        <FieldGroup label={c.program}>
          <Segments
            label={c.program}
            options={[
              { value: "", label: c.any },
              ...lists.yachtPrograms.map((value) => ({
                value: value as string,
                label: formatJobYachtProgram(value, language),
              })),
            ]}
            value={draft.yachtProgram ?? ""}
            onChange={(value) =>
              change({
                yachtProgram: (value ||
                  null) as PublicJobSearchFilters["yachtProgram"],
              })
            }
          />
        </FieldGroup>
        <RangeField
          label={c.length}
          unit="m"
          minimum={publicJobYachtLengthSlider.minimumMetres}
          maximum={publicJobYachtLengthSlider.maximumMetres}
          step={publicJobYachtLengthSlider.stepMetres}
          value={{
            from: draft.yachtLengthMinMetres,
            to: draft.yachtLengthMaxMetres,
          }}
          onChange={({ from, to }) =>
            change({ yachtLengthMinMetres: from, yachtLengthMaxMetres: to })
          }
        />
        <RangeField
          label={c.crewSize}
          minimum={publicJobCrewSizeSlider.minimumCrewMembers}
          maximum={publicJobCrewSizeSlider.maximumCrewMembers}
          step={publicJobCrewSizeSlider.stepCrewMembers}
          value={{
            from: draft.crewMemberCountMin,
            to: draft.crewMemberCountMax,
          }}
          onChange={({ from, to }) =>
            change({ crewMemberCountMin: from, crewMemberCountMax: to })
          }
        />
        <Choices
          label={c.flag}
          options={nationalityOptionsForLanguage(language).map((country) => ({
            value: country.code as string,
            label: countryWithFlag(country, language),
          }))}
          value={draft.yachtFlagCountryCodes}
          maximum={12}
          onChange={(yachtFlagCountryCodes) =>
            change({ yachtFlagCountryCodes })
          }
        />
      </Fields>
    </FilterDialog>
  );
}
