// Writes app/lib/countryList.ts. The package with everything about every
// country would weigh 600 KB on a phone; the site only needs their names, the
// word for a nationality and the dial code.
//
//   node scripts/make-country-list.mjs

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import countries from "world-countries";

/** Where the parts in the package do not make up the code people dial. */
const dialCodes = { EH: "+212", SH: "+290", VA: "+39" };

function dialCode({ cca2, idd: { root, suffixes } }) {
  if (!suffixes.length) return "";
  // More than one means that the rest belongs to the number: the United
  // States have +1, and 201 is the area around Jersey City.
  return dialCodes[cca2] ?? (suffixes.length > 1 ? root : root + suffixes[0]);
}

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
        dialCode(country),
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
  dialCode: string,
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
