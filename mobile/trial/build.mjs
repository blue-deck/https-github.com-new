// Builds the site for the trials of the apps. It must never reach the real
// database, so this copy of the project only knows this computer:
//   node mobile/trial/build.mjs
// It changes files of the project and therefore runs only on a copy that is
// thrown away, such as on the machines of GitHub.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

if (!process.env.CI) {
  console.error("Only for a copy of the project: set CI=1 there.");
  process.exit(1);
}
const root = new URL("../../", import.meta.url);
const real = "https://onftggrmmpvvwgxxzywo.supabase.co";
const site = "http://localhost:3000";
for (const path of ["app/lib/supabaseConfig.ts", "next.config.ts"]) {
  const place = new URL(path, root);
  const text = readFileSync(place, "utf8");
  if (!text.includes(real)) throw new Error(`${path} has changed.`);
  writeFileSync(
    place,
    text
      .replaceAll(real, site)
      // Safari's engine would ask this computer for https.
      .replace('"upgrade-insecure-requests",', ""),
  );
}
writeFileSync(
  new URL(".env.production", root),
  [
    `NEXT_PUBLIC_SITE_URL=${site}`,
    `NEXT_PUBLIC_SUPABASE_URL=${site}`,
    "NEXT_PUBLIC_SUPABASE_ANON_KEY=trial",
    "",
  ].join("\n"),
);
execFileSync("npx", ["next", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
