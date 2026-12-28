import assert from "node:assert/strict";
import test from "node:test";
import { yachtPositionTitles } from "../app/lib/yachtOperations.ts";
import { loadModule } from "./helpers/loadModule.mjs";

const { translatePhrase } = loadModule("app/lib/i18n.ts");
const { reviewedTurkishPhrases } = loadModule("app/lib/phraseTranslations.reviewed.ts");
const { messageTurkishPhrases } = loadModule("app/lib/phraseTranslations.messages.ts");

test("reviewed phrases override the generated dictionary", () => {
  for (const [phrase, turkish] of Object.entries(reviewedTurkishPhrases)) {
    assert.equal(translatePhrase(phrase, "tr"), turkish);
    assert.equal(translatePhrase(phrase, "en"), phrase);
  }
  assert.equal(translatePhrase("Bosun", "tr"), "Lostromo");
  assert.equal(translatePhrase("Crew heads cleaned", "tr"), "Mürettebat tuvaletleri temizlendi");
});

test("every position has a sensible Turkish label", () => {
  for (const title of yachtPositionTitles) {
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
});

test("counters are translated without touching other text", () => {
  assert.equal(translatePhrase("3 open · 12 completed", "tr"), "3 açık · 12 tamamlandı");
  assert.equal(translatePhrase("0 waiting", "tr"), "0 bekliyor");
  assert.equal(translatePhrase("1 task", "tr"), "1 görev");
  assert.equal(translatePhrase("Checklist task 2", "tr"), "Kontrol listesi görevi 2");
  assert.equal(translatePhrase("3 open doors", "tr"), "3 open doors");
});
