"use client";

import { useEffect, useState } from "react";
import { nationalityOptions } from "./countries";

export type LocationSuggestion = {
  key: string;
  label: string;
  detail: string;
};

type OpenMeteoSearchResponse = {
  results?: Array<{
    id: number;
    name: string;
    country?: string;
    admin1?: string;
    admin2?: string;
  }>;
};

type Found = { query: string; suggestions: LocationSuggestion[] };

const minimumLetters = 3;
const nothing: LocationSuggestion[] = [];

/**
 * Places that fit what somebody is typing. A country is recognized at once,
 * everything else is looked up after a short pause.
 */
export function useLocationSuggestions(text: string, active: boolean) {
  const query = text.trim();
  const [found, setFound] = useState<Found | null>(null);
  const country = active ? exactCountrySuggestion(query) : undefined;
  const lookUp = active && !country && query.length >= minimumLetters;

  useEffect(() => {
    if (!lookUp) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let suggestions = nothing;
      try {
        suggestions = await searchLocations(query, controller.signal);
      } catch {
        // Without an answer the typed text stays as it is.
      }
      if (!controller.signal.aborted) setFound({ query, suggestions });
    }, 450);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [lookUp, query]);

  const complete = Boolean(country) || (lookUp && found?.query === query);
  return {
    suggestions: country
      ? [country]
      : lookUp && found?.query === query
        ? found.suggestions
        : nothing,
    searching: lookUp && !complete,
    complete,
  };
}

async function searchLocations(query: string, signal: AbortSignal) {
  const response = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=en&format=json`,
    { signal },
  );
  if (!response.ok) throw new Error("location_search_failed");

  const data = (await response.json()) as OpenMeteoSearchResponse;
  const places = (data.results || []).map((item) => {
    const country = cleanLocationCountry(item.country);
    const label = [item.name, country].filter(Boolean).join(", ");
    const detail = [item.admin1, item.admin2]
      .filter((part) => part && part !== item.name && part !== country)
      .join(" · ");
    return { key: `${item.id}-${label}\n${detail}`, label, detail };
  });

  const seen = new Set<string>();
  return [...countrySuggestions(query), ...places].filter((place) => {
    const identity = `${place.label}\n${place.detail}`;
    if (!place.label || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

export function cleanLocationCountry(country?: string) {
  if (!country) return "";
  const replacements: Record<string, string> = {
    "Republic of Turkey": "Turkey",
    "Republic of Türkiye": "Turkey",
    Türkiye: "Turkey",
    "United States of America": "United States",
    "Russian Federation": "Russia",
    "United Kingdom of Great Britain and Northern Ireland": "United Kingdom",
    "United Arab Emirates": "UAE",
  };

  if (replacements[country]) return replacements[country];
  return country
    .replace(/^Republic of /, "")
    .replace(/^Kingdom of /, "")
    .replace(/^State of /, "")
    .replace(/^Commonwealth of /, "")
    .trim();
}

function countrySuggestions(query: string): LocationSuggestion[] {
  const start = normalizeLocationText(query);
  if (!start) return [];
  return nationalityOptions
    .filter((country) =>
      countrySearchTerms(country.code, country.country).some((term) =>
        term.startsWith(start),
      ),
    )
    .slice(0, 4)
    .map(countrySuggestion);
}

function exactCountrySuggestion(query: string) {
  const name = normalizeLocationText(query);
  const country = name
    ? nationalityOptions.find((item) =>
        countrySearchTerms(item.code, item.country).includes(name),
      )
    : undefined;
  return country ? countrySuggestion(country) : undefined;
}

function countrySuggestion(country: { code: string; country: string }) {
  return {
    key: `country-${country.code}`,
    label: cleanLocationCountry(country.country),
    detail: "",
  };
}

function countrySearchTerms(code: string, country: string) {
  const terms = [code, country];
  if (code === "TR") terms.push("Turkey", "Türkiye");
  return terms.map(normalizeLocationText);
}

function normalizeLocationText(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("en-US")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ı/g, "i");
}
