import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

const files = globSync("app/**/*.{ts,tsx}").map((file) => ({
  file,
  text: readFileSync(file, "utf8"),
}));

test("what runs in the browser never asks the database for records", () => {
  const users = files.filter(({ text }) =>
    /(?:from|import\()\s*"[./]*\/supabase"/.test(text),
  );
  assert.ok(users.length >= 5);
  for (const { file, text } of users) {
    const parts = [...text.matchAll(/\bsupabase\s*\.\s*(\w+)/g)];
    for (const [, part] of parts) {
      assert.ok(["auth", "storage"].includes(part), `${file}: ${part}`);
    }
    // Only one place hands files over, and nothing passes the client on.
    if (parts.some(([, part]) => part === "storage")) {
      assert.equal(file, "app/lib/storedFiles.ts");
    }
  }
});

test("only the sign-in is asked with the public key", () => {
  for (const { file, text } of files) {
    const clients = text.matchAll(
      /(\w+) = createClient\(\s*[^;]*?\b(?:\w*[aA]nonKey\b|\w+_ANON_KEY)[^;]*;/g,
    );
    for (const [, name] of clients) {
      const parts = [
        ...text.matchAll(new RegExp(`\\b${name}\\s*\\.(\\w+)`, "g")),
      ];
      for (const [, part] of parts) {
        assert.equal(part, "auth", `${file}: ${name}.${part}`);
      }
    }
  }
});
