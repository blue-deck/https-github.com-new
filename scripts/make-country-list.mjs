// Writes app/lib/countryList.ts. The package with everything about every
// country would weigh 600 KB on a phone; the site only needs their names and
// the word for a nationality.
//
//   node scripts/make-country-list.mjs

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import countries from "world-countries";

/** Some of the Turkish names begin with a small letter. */
function capitalized(name) {
  return name.charAt(0).toLocaleUpperCase("tr") + name.slice(1);
}

export function countryListSource() {
  const lines = countries
    .toSorted((a, b) => (a.cca2 < b.cca2 ? -1 : 1))
    .map((country) =>
      JSON.stringify([
        country.cca2,
        country.name.common,
        capitalized(country.translations.tur.common),
        country.demonyms?.eng?.m || "",
        country.independent ? 1 : 0,
        country.region === "Europe" ? 1 : 0,
      ]),
    );
  return `// Made by scripts/make-country-list.mjs. Do not edit it by hand.

type Entry = [
  code: string,
  name: string,
  turkishName: string,
  nationality: string,
  independent: 0 | 1,
  inEurope: 0 | 1,
];

// prettier-ignore
export const countryList: Entry[] = [
${lines.map((line) => `  ${line},`).join("\n")}
];
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(
    new URL("../app/lib/countryList.ts", import.meta.url),
    countryListSource(),
  );
}
