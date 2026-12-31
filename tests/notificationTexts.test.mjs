import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { messageText, messagesWaitingText, notificationText } = loadModule(
  "app/lib/notificationTexts.ts",
);
const { notificationLook } = loadModule("app/[lang]/notifications/looks.ts");

const migration = readFileSync(
  new URL(
    "../supabase/migrations/20261231120000_notifications.sql",
    import.meta.url,
  ),
  "utf8",
);

/** Everything the database can tell a member, with all it knows about it. */
const facts = {
  crew_invited: { name: "Kaan Demir", yacht: "M/Y Deniz", position: "Chef" },
  invitation_answered: {
    answer: "accepted",
    name: "Mert Işık",
    yacht: "M/Y Deniz",
  },
  crew_left: { name: "Mert Işık", yacht: "M/Y Deniz" },
  crew_removed: { yacht: "M/Y Deniz" },
  checklist_assigned: {
    title: "Güverte",
    yacht: "M/Y Deniz",
    day: "2027-01-05",
  },
  checklist_returned: { title: "Güverte", yacht: "M/Y Deniz" },
  checklist_done: { title: "Güverte", yacht: "M/Y Deniz", name: "Mert Işık" },
  checklists_due: { count: 2 },
  document_expiring: { document: "Passport", day: "2027-01-05", stage: "week" },
  report_received: {},
  support_message: {},
};

test("the site has words and a picture for everything the database tells", () => {
  const known = migration
    .match(/kind text not null check \(kind in \(([^)]*)\)/)[1]
    .match(/\w+/g);
  for (const kind of Object.keys(facts)) assert.ok(known.includes(kind), kind);

  for (const [kind, about] of Object.entries(facts)) {
    assert.ok(notificationLook(kind).icon, kind);
    const [english, turkish] = ["en", "tr"].map((language) =>
      notificationText(kind, about, language),
    );
    for (const { title, body } of [english, turkish]) {
      assert.ok(title && body, kind);
      assert.doesNotMatch(`${title} ${body}`, /undefined|null|NaN/, kind);
      assert.doesNotMatch(`${title} ${body}`, /\s{2}|^\s|\s$| ,/, kind);
    }
    assert.notEqual(english.title, turkish.title, kind);
    assert.doesNotMatch(
      `${turkish.title} ${turkish.body}`,
      /Stewardess|Chef|Passport|January/,
      kind,
    );
  }
});

test("a text says what really happened", () => {
  const says = (kind, change, language = "en") => {
    const { title, body } = notificationText(
      kind,
      { ...facts[kind], ...change },
      language,
    );
    return `${title}: ${body}`;
  };
  assert.match(says("invitation_answered", { answer: "declined" }), /declined/);
  assert.equal(
    says("checklists_due", { count: 1 }),
    "Due today: One checklist has to be finished today.",
  );
  assert.match(says("document_expiring", { stage: "day" }), /^Document exp/);
  assert.equal(
    says("document_expiring", {}, "tr"),
    "Belgenin süresi yaklaşıyor: Pasaport: son geçerli gün 5 Oca 2027.",
  );
  // The captain gave this document its name, so it stays as it is.
  assert.match(
    says("document_expiring", { yacht: "M/Y Deniz" }, "tr"),
    /Passport, M\/Y Deniz/,
  );
  assert.doesNotMatch(says("checklist_assigned", { day: undefined }), /due/);
  assert.doesNotMatch(says("crew_invited", { position: undefined }), / as /);
});

test("a person without a name and an unknown kind are still readable", () => {
  assert.match(
    notificationText("crew_left", { yacht: "M/Y Deniz" }, "tr").body,
    /^Bir BlueDeck üyesi yattan ayrıldı/,
  );
  // The database may already be newer than an open page.
  assert.deepEqual(notificationText("something_new", { a: 1 }, "tr"), {
    title: "Yeni bildirim",
    body: "",
  });
});

test("a message shows its words on the device but not in an email", () => {
  const conversation = { name: "Kaan Demir", count: 2, text: "Yarın 09:00" };
  assert.deepEqual(messageText(conversation, "tr"), {
    title: "Kaan Demir",
    body: "Yarın 09:00",
  });
  for (const language of ["en", "tr"]) {
    const { title, body } = messagesWaitingText(conversation, language);
    assert.match(title, /^Kaan Demir /);
    assert.match(body, /^2 /);
    assert.doesNotMatch(`${title}${body}`, /09:00/);
  }
});
