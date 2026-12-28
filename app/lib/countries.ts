import { countryList } from "./countryList";

export type CountryLanguage = "en" | "tr";

export type BlueDeckCountry = {
  flag: string;
  code: string;
  country: string;
  countryEn: string;
  countryTr: string;
  nationality: string;
  dial: string;
  independent: boolean;
  inEurope: boolean;
};

export type BlueDeckNationalityOption = BlueDeckCountry;

function asciiCountryName(value: string) {
  return value
    .replaceAll("’", "'")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** A flag is written with the two letters of the country. */
function flagOf(code: string) {
  const letters = [...code].map((letter) => 0x1f1a5 + letter.charCodeAt(0));
  return String.fromCodePoint(...letters);
}

export const nationalityOptions: BlueDeckNationalityOption[] = countryList
  .map(
    ([code, country, countryTr, nationality, dial, independent, inEurope]) => {
      const countryEn = code === "TR" ? "Turkey" : asciiCountryName(country);
      return {
        flag: flagOf(code),
        code,
        country,
        countryEn,
        countryTr,
        nationality: nationality || countryEn,
        dial,
        independent: independent === 1,
        inEurope: inEurope === 1,
      };
    },
  )
  .sort((a, b) => sortBlueDeckCountries(a, b, "en"));

export const blueDeckCountries: BlueDeckCountry[] = nationalityOptions.filter(
  (country) => country.dial,
);

const countriesByDialCode = [...blueDeckCountries].sort(
  (a, b) =>
    b.dial.length - a.dial.length ||
    Number(b.independent) - Number(a.independent),
);

/**
 * The country of a phone number. Some have the same code: then it is the one
 * that was chosen, or the main one, such as the United Kingdom and not Jersey.
 */
export function countryOfPhone(
  number: string,
  chosen: BlueDeckCountry | null = null,
) {
  const value = number.trim();
  const fits = (country: BlueDeckCountry) => value.startsWith(country.dial);
  if (chosen && (!value || fits(chosen))) return chosen;
  return (value && countriesByDialCode.find(fits)) || chosen;
}

export const nationalityFilterValues = Array.from(
  new Set(
    nationalityOptions.flatMap((country) => [
      country.countryEn,
      country.nationality,
    ]),
  ),
);

export function countryNameForLanguage(
  country: BlueDeckNationalityOption,
  language: CountryLanguage,
) {
  return language === "tr" ? country.countryTr : country.countryEn;
}

export function nationalityOptionsForLanguage(language: CountryLanguage) {
  return [...nationalityOptions].sort((a, b) =>
    sortBlueDeckCountries(a, b, language),
  );
}

export function countryOptionFromNationalityValue(value: unknown) {
  if (typeof value !== "string") return undefined;
  const normalized = normalizeCountrySearchText(value);
  if (!normalized) return undefined;

  const matches = nationalityOptions.filter((country) =>
    [
      country.code,
      country.country,
      country.countryEn,
      country.countryTr,
      country.nationality,
    ].some((candidate) => normalizeCountrySearchText(candidate) === normalized),
  );
  // "Indian" is said of India and of a few islands without a state.
  return matches.find((country) => country.independent) ?? matches[0];
}

export function nationalityStorageValue(country: BlueDeckNationalityOption) {
  return country.countryEn;
}

export function canonicalNationalityValue(value: unknown) {
  if (typeof value !== "string") return "";
  const trimmedValue = value.trim();
  const country = countryOptionFromNationalityValue(trimmedValue);
  return country ? nationalityStorageValue(country) : trimmedValue;
}

export function nationalityValueMatchesCountry(
  nationalityValue: string,
  countryValue: string,
) {
  const selectedCountry = countryOptionFromNationalityValue(countryValue);
  if (!selectedCountry) return false;

  const normalizedValue = normalizeCountrySearchText(nationalityValue);
  return [
    selectedCountry.code,
    selectedCountry.country,
    selectedCountry.countryEn,
    selectedCountry.countryTr,
    selectedCountry.nationality,
  ].some(
    (candidate) => normalizeCountrySearchText(candidate) === normalizedValue,
  );
}

export function searchNationalityOptions(
  query: string,
  language: CountryLanguage,
) {
  const ordered = nationalityOptionsForLanguage(language);
  const normalizedQuery = normalizeCountrySearchText(query);
  if (!normalizedQuery) return ordered;

  return ordered
    .map((country, stableIndex) => ({
      country,
      stableIndex,
      score: countrySearchScore(
        countryNameForLanguage(country, language),
        normalizedQuery,
      ),
    }))
    .filter((result) => Number.isFinite(result.score))
    .sort((a, b) => a.score - b.score || a.stableIndex - b.stableIndex)
    .map((result) => result.country);
}

export function countryOptionFromCode(value: unknown) {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toUpperCase();
  return nationalityOptions.find((country) => country.code === code);
}

export function isBlueDeckCountryCode(value: unknown): value is string {
  return Boolean(countryOptionFromCode(value));
}

export function countryWithFlag(
  country: BlueDeckNationalityOption,
  language: CountryLanguage,
) {
  return `${country.flag} ${countryNameForLanguage(country, language)}`;
}

export function formatCountryWithFlag(code: string, language: CountryLanguage) {
  const country = countryOptionFromCode(code);
  return country ? countryWithFlag(country, language) : "";
}

function normalizeCountrySearchText(value: string) {
  return value
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function countrySearchScore(value: string, normalizedQuery: string) {
  const normalizedValue = normalizeCountrySearchText(value);
  if (normalizedValue === normalizedQuery) return 0;
  if (normalizedValue.startsWith(normalizedQuery)) return 10;
  if (
    normalizedValue.split(" ").some((word) => word.startsWith(normalizedQuery))
  ) {
    return 20;
  }

  const containsAt = normalizedValue.indexOf(normalizedQuery);
  if (containsAt >= 0) return 30 + containsAt;

  let queryIndex = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  for (let index = 0; index < normalizedValue.length; index += 1) {
    if (normalizedValue[index] !== normalizedQuery[queryIndex]) continue;
    if (firstMatch < 0) firstMatch = index;
    lastMatch = index;
    queryIndex += 1;
    if (queryIndex === normalizedQuery.length) {
      return 100 + firstMatch + (lastMatch - firstMatch - queryIndex);
    }
  }

  return Number.POSITIVE_INFINITY;
}

function countryPriority(country: BlueDeckCountry) {
  if (country.code === "TR") return 0;
  if (country.inEurope) return 1;
  if (country.code === "US") return 2;
  if (country.code === "RU") return 3;
  if (country.code === "AE") return 4;
  if (country.code === "IL") return 5;
  return 6;
}

function sortBlueDeckCountries(
  a: BlueDeckCountry,
  b: BlueDeckCountry,
  language: CountryLanguage,
) {
  const priority = countryPriority(a) - countryPriority(b);
  if (priority !== 0) return priority;
  return countryNameForLanguage(a, language).localeCompare(
    countryNameForLanguage(b, language),
    language === "tr" ? "tr-TR" : "en-US",
  );
}
