import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { checklistFrequencies, yachtPositionTitles } from "../app/lib/yachtOperations.ts";

const asModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const compile = (path) => ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
let i18n = compile("app/lib/i18n.ts");
for (const name of ["generated", "messages", "reviewed"]) {
  i18n = i18n.replace(`"./phraseTranslations.${name}"`, JSON.stringify(asModule(compile(`app/lib/phraseTranslations.${name}.ts`))));
}
const { translatePhrase } = await import(asModule(i18n));
const { reviewedTurkishPhrases } = await import(asModule(compile("app/lib/phraseTranslations.reviewed.ts")));
const { messageTurkishPhrases } = await import(asModule(compile("app/lib/phraseTranslations.messages.ts")));

test("reviewed phrases override the generated dictionary", () => {
  for (const [phrase, turkish] of Object.entries(reviewedTurkishPhrases)) {
    assert.equal(translatePhrase(phrase, "tr"), turkish);
    assert.equal(translatePhrase(phrase, "en"), phrase);
  }
  assert.equal(translatePhrase("Bosun", "tr"), "Lostromo");
  assert.equal(translatePhrase("Crew heads cleaned", "tr"), "Mürettebat tuvaletleri temizlendi");
});

test("every position and frequency has a sensible Turkish label", () => {
  for (const title of [...yachtPositionTitles, ...checklistFrequencies]) {
    const label = translatePhrase(title, "tr");
    assert.doesNotMatch(label, /Güveç|Bozun|İlk Dost|Subay|Komiser|Kadırga|Takipçi|^İzle$/, title);
    if (!["Staff Captain", "Purser"].includes(title)) assert.notEqual(label, title);
  }
});

test("every message has its own Turkish text", () => {
  for (const [message, turkish] of Object.entries(messageTurkishPhrases)) {
    assert.equal(Object.hasOwn(reviewedTurkishPhrases, message), false, `${message} is translated twice`);
    assert.equal(translatePhrase(message, "tr"), turkish);
    assert.notEqual(turkish, message);
  }
  assert.equal(
    translatePhrase("Engineering is outside your checklist authority.", "tr"),
    "Mühendislik bölümü için kontrol listesi oluşturma yetkiniz yok.",
  );
});

test("counters are translated without touching other text", () => {
  assert.equal(translatePhrase("3 open · 12 completed", "tr"), "3 açık · 12 tamamlandı");
  assert.equal(translatePhrase("0 waiting", "tr"), "0 bekliyor");
  assert.equal(translatePhrase("1 task", "tr"), "1 görev");
  assert.equal(translatePhrase("Checklist task 2", "tr"), "Kontrol listesi görevi 2");
  assert.equal(translatePhrase("3 open doors", "tr"), "3 open doors");
});
