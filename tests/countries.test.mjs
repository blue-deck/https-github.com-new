import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { countryListSource } from "../scripts/make-country-list.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const {
  blueDeckCountries,
  canonicalNationalityValue,
  countryNameForLanguage,
  countryOfPhone,
  countryOptionFromNationalityValue,
  nationalityOptions,
  nationalityOptionsForLanguage,
  nationalityStorageValue,
  nationalityValueMatchesCountry,
  searchNationalityOptions,
} = loadModule("app/lib/countries.ts");

test("the list of countries is what the package says", async () => {
  // After an update of the package: node scripts/make-country-list.mjs
  assert.equal(
    await readFile(
      new URL("../app/lib/countryList.ts", import.meta.url),
      "utf8",
    ),
    countryListSource(),
  );
});

test("nationality picker contains every country with Turkey and Europe first", () => {
  assert.equal(nationalityOptions.length, 250);
  assert.equal(new Set(nationalityOptions.map((country) => country.code)).size, 250);

  for (const language of ["en", "tr"]) {
    const ordered = nationalityOptionsForLanguage(language);
    assert.equal(ordered[0]?.code, "TR");

    const lastEuropeanIndex = ordered.reduce(
      (lastIndex, country, index) =>
        country.inEurope ? index : lastIndex,
      -1,
    );
    const firstOtherIndex = ordered.findIndex(
      (country) => country.code !== "TR" && !country.inEurope,
    );
    assert.ok(lastEuropeanIndex > 0);
    assert.ok(firstOtherIndex > lastEuropeanIndex);
  }
});

test("country names follow the selected site language", () => {
  const turkey = nationalityOptions.find((country) => country.code === "TR");
  const germany = nationalityOptions.find((country) => country.code === "DE");
  assert.ok(turkey && germany);
  assert.equal(countryNameForLanguage(turkey, "en"), "Turkey");
  assert.equal(countryNameForLanguage(turkey, "tr"), "Türkiye");
  assert.equal(countryNameForLanguage(germany, "en"), "Germany");
  assert.equal(countryNameForLanguage(germany, "tr"), "Almanya");

  for (const country of nationalityOptions) {
    assert.match(countryNameForLanguage(country, "en"), /^[\x20-\x7E]+$/);
    assert.ok(countryNameForLanguage(country, "tr").length > 0);
  }
});

test("country search ranks localized names and keeps languages separate", () => {
  assert.equal(searchNationalityOptions("alm", "tr")[0]?.code, "DE");
  assert.equal(searchNationalityOptions("ger", "en")[0]?.code, "DE");
  assert.equal(searchNationalityOptions("tur", "en")[0]?.code, "TR");
  assert.equal(searchNationalityOptions("tür", "tr")[0]?.code, "TR");
  assert.equal(
    searchNationalityOptions("Germany", "tr").some(
      (country) => country.code === "DE",
    ),
    false,
  );
});

test("country values are unique for new profiles and recognize legacy demonyms", () => {
  assert.equal(
    new Set(nationalityOptions.map(nationalityStorageValue)).size,
    nationalityOptions.length,
  );
  const germany = countryOptionFromNationalityValue("German");
  assert.equal(germany?.code, "DE");
  assert.equal(germany && nationalityStorageValue(germany), "Germany");
  assert.equal(nationalityValueMatchesCountry("German", "Germany"), true);
  assert.equal(nationalityValueMatchesCountry("Germany", "Germany"), true);
  assert.equal(nationalityValueMatchesCountry("German", "France"), false);

  const turkey = countryOptionFromNationalityValue("Turkish");
  assert.equal(turkey?.code, "TR");
  assert.equal(turkey && nationalityStorageValue(turkey), "Turkey");
  assert.equal(canonicalNationalityValue("Turkish"), "Turkey");
  assert.equal(canonicalNationalityValue(" turkish "), "Turkey");
  assert.equal(nationalityValueMatchesCountry("Turkish", "Turkey"), true);
});

test("a country has the dial code people know it by", () => {
  const dial = (code) =>
    nationalityOptions.find((country) => country.code === code).dial;
  assert.deepEqual(
    ["TR", "US", "CA", "RU", "KZ", "DO", "GB", "VA", "BS"].map(dial),
    ["+90", "+1", "+1", "+7", "+7", "+1", "+44", "+39", "+1242"],
  );
  for (const country of blueDeckCountries) {
    assert.match(country.dial, /^\+\d{1,6}$/, country.code);
  }
});

test("a phone number shows its country", () => {
  const found = (number, chosen) => countryOfPhone(number, chosen)?.code;
  assert.equal(found("+90 555 111 22 33"), "TR");
  assert.equal(found("+44 7700 900123"), "GB");
  assert.equal(found("+1 305 555 0100"), "US");
  assert.equal(found("+1242 555 0100"), "BS");
  assert.equal(found("0555 111 22 33"), undefined);
  assert.equal(found(""), undefined);

  // Canada has the code of the United States, so what was chosen counts.
  const canada = nationalityOptions.find((country) => country.code === "CA");
  assert.equal(found("", canada), "CA");
  assert.equal(found("+1 416 555 0100", canada), "CA");
  assert.equal(found("+90 555 111 22 33", canada), "TR");
});

test("My Profile keeps the country and not how it was typed", async () => {
  const profilePage = await readFile(
    new URL("../app/[lang]/profile/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(profilePage, /<NationalitySearchField/);
  assert.match(
    profilePage,
    /nationality: canonicalNationalityValue\(profile\.nationality\)/,
  );
});
