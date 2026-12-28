import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const address = "/api/team-couple";
const { MemberApiError } = drawing();

const person = (change) => ({
  relationshipId: "r1",
  version: 2,
  publicCrewId: "3A77719F",
  fullName: "Mert Işık",
  currentPosition: "Chief Steward",
  accountRole: "crew",
  isAvailable: true,
  ...change,
});
const request = (change) => ({
  ...person(change),
  invitedAt: new Date().toISOString(),
});

/** The page, with these people. */
function page(people = {}, { language = "tr", role = "crew" } = {}) {
  const html = drawing({
    language,
    account: signedIn(role),
    answers: {
      [address]:
        people instanceof Error
          ? people
          : {
              dashboard: {
                ownCrewId: "55DF22F1",
                members: [],
                incomingInvites: [],
                outgoingInvites: [],
                ...people,
              },
            },
    },
  }).draw("app/[lang]/portal/team/TeamPage.tsx", "TeamPage");
  return { html, text: readable(html), actions: buttons(html) };
}

test("whoever is alone reads how to add somebody", () => {
  const { text, actions } = page();
  assert.match(text, /Henüz kimseyle bağlı değilsiniz/);
  assert.match(text, /Crew ID 55DF22F1 Sizi eklemek isteyen kişiye verin/);
  assert.deepEqual(actions, ["Kişi ekle", "Kopyala"]);
});

test("the own people, the ones who ask and the ones who were asked", () => {
  const { text, actions } = page({
    members: [
      person(),
      person({
        relationshipId: "r2",
        fullName: "Jo Miller",
        publicCrewId: "FDF6528E",
        currentPosition: "",
        isAvailable: false,
      }),
    ],
    incomingInvites: [request({ relationshipId: "r3", fullName: "Kaan" })],
    outgoingInvites: [
      request({
        relationshipId: "r4",
        fullName: "Crew ID 1A2B3C4D",
        publicCrewId: "1A2B3C4D",
        currentPosition: "",
      }),
    ],
  });
  assert.match(text, /Kaan İlanlara sizinle birlikte başvurmak istiyor/);
  assert.match(text, /MI Mert Işık Baş Kamarot · Crew ID 3A77719F/);
  // Somebody who cannot apply holds everybody up, so it is said.
  assert.match(text, /Jo Miller Crew ID FDF6528E Şu anda başvuramıyor/);
  assert.match(text, /Crew ID 1A2B3C4D Gönderildi: Bugün/);
  assert.equal(actions[0], "Kişi ekle");
  assert.ok(actions.includes("Geri çek"));
  assert.doesNotMatch(text, /Henüz kimseyle bağlı değilsiniz/);
});

test("yacht owners read whom the page is for", () => {
  const html = page(new MemberApiError("No", 403, "crew_only"), {
    language: "en",
    role: "owner",
  }).html;
  assert.match(readable(html), /Couples and teams are for crew and captains/);
  assert.ok(links(html).some(([, href]) => href === "/hiring"));
  assert.deepEqual(buttons(html), []);
  // Anything else can be tried again.
  const failed = page(new MemberApiError("No", 500, ""), { language: "en" });
  assert.deepEqual(failed.actions, ["Try again"]);
});

/** A part of the page in use: what it asks, sends, says and loads again. */
function use(path, name, props, { refused, agrees, answer } = {}) {
  const { react, show } = stage();
  const sent = [];
  const said = [];
  const renewed = [];
  const asked = [];
  const part = loadModule(path, {
    react,
    "next/link": { __esModule: true, default: "a" },
    "next/navigation": { useRouter: () => ({}), usePathname: () => "/" },
    "app/lib/supabase.ts": { supabase: {} },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
    "app/lib/feedback.ts": {
      notify: {
        success: (text) => said.push(text),
        error: (text) => said.push(`! ${text}`),
      },
      confirmAction: async ({ title }) => (asked.push(title), agrees),
    },
    "app/lib/memberApi.ts": {
      memberApi: async (path, { method, body }) => {
        sent.push([method, body]);
        if (refused) throw refused;
      },
      memberApiMessage: (error) => error.message,
      refreshMemberData: (...addresses) => renewed.push(...addresses),
      useMemberData: () => ({ data: answer }),
    },
  })[name];
  const on = (component, given) => {
    const shown = show(() => component(given));
    const parts = () => partsOf(shown.now);
    return {
      /** The first element with such properties. */
      find: (matches) => parts().find(({ props }) => matches(props)),
      /** A row that does something by itself, and what stands at its end. */
      endOf(row) {
        const { type, props } = parts().find(({ type }) => type.name === row);
        const { trailing } = on(type, props).find((has) => has.trailing).props;
        return partsOf(trailing);
      },
    };
  };
  return { sent, said, renewed, asked, ...on(part, props) };
}
const settled = () => new Promise((resolve) => setImmediate(resolve));

const dialog = "app/[lang]/portal/team/AddPersonDialog.tsx";

test("somebody is added by the Crew ID", async () => {
  let closed = 0;
  const props = { onClose: () => (closed += 1) };
  const add = use(dialog, "AddPersonDialog", props);
  const send = () => add.find(({ onSubmit }) => onSubmit).props.onSubmit();
  const type = (value) =>
    add.find(({ onChange }) => onChange).props.onChange({ target: { value } });

  send();
  await settled();
  assert.deepEqual([add.sent, closed], [[], 0]);
  assert.equal(
    add.find(({ error }) => error)?.props.error,
    "Bir Crew ID yazın.",
  );

  type(" 3a77719f ");
  send();
  await settled();
  assert.deepEqual(add.sent, [["POST", { crewId: "3a77719f" }]]);
  assert.deepEqual([add.said, closed], [["İstek gönderildi."], 1]);
  assert.deepEqual(add.renewed, [address, "/api/account/overview"]);

  // A refusal is said where the Crew ID stands, and the window stays.
  const refused = new MemberApiError("This is your own Crew ID.", 400, "");
  const wrong = use(dialog, "AddPersonDialog", props, { refused });
  wrong
    .find(({ onChange }) => onChange)
    .props.onChange({ target: { value: "55DF22F1" } });
  wrong.find(({ onSubmit }) => onSubmit).props.onSubmit();
  await settled();
  assert.equal(closed, 1);
  assert.equal(
    wrong.find(({ error }) => error)?.props.error,
    "Bu sizin kendi Crew ID’niz.",
  );
  assert.equal(wrong.find(({ onSubmit }) => onSubmit).props.busy, false);
});

const offer = "app/components/invitations/TeamRequestOffer.tsx";

test("a request is answered with its version", async () => {
  for (const [choice, method, words] of [
    ["accept", "PATCH", /^Mert Işık ile bağlandınız/],
    ["decline", "DELETE", /^İstek reddedildi/],
  ]) {
    const asked = use(offer, "TeamRequestOffer", { request: request() });
    asked.find(({ onAnswer }) => onAnswer).props.onAnswer(choice);
    await settled();
    assert.deepEqual(asked.sent, [
      [method, { relationshipId: "r1", action: choice, expectedVersion: 2 }],
    ]);
    assert.match(asked.said[0], words);
  }

  // It was taken back in the meantime: the page shows what is true now.
  const refused = new MemberApiError("This has changed in the meantime.", 409);
  const late = use(
    offer,
    "TeamRequestOffer",
    { request: request() },
    { refused },
  );
  late.find(({ onAnswer }) => onAnswer).props.onAnswer("accept");
  await settled();
  const { problem, busy } = late.find(({ onAnswer }) => onAnswer).props;
  assert.equal(problem, "Durum bu arada değişti.");
  assert.equal(busy, null);
  assert.deepEqual(late.said, []);
  assert.deepEqual(late.renewed, [address, "/api/account/overview"]);
});

const team = "app/[lang]/portal/team/TeamPage.tsx";

test("a link is ended once the member is sure", async () => {
  const answer = {
    dashboard: {
      ownCrewId: "55DF22F1",
      members: [person()],
      incomingInvites: [],
      outgoingInvites: [],
    },
  };
  for (const agrees of [false, true]) {
    const own = use(team, "TeamPage", {}, { agrees, answer });
    const menu = own.endOf("PartnerRow").find(({ props }) => props.subject);
    assert.deepEqual(menu.props.subject, { kind: "team", id: "r1" });
    menu.props.children(() => {}).props.onClick();
    await settled();
    assert.deepEqual(own.asked, ["Mert Işık ile bağlantınız kaldırılsın mı?"]);
    const end = {
      relationshipId: "r1",
      action: "remove",
      expectedVersion: 2,
    };
    assert.deepEqual(own.sent, agrees ? [["DELETE", end]] : []);
  }
});

test("a request can be taken back", async () => {
  const answer = {
    dashboard: {
      ownCrewId: "55DF22F1",
      members: [],
      incomingInvites: [],
      outgoingInvites: [request()],
    },
  };
  const own = use(team, "TeamPage", {}, { answer });
  own.endOf("SentRequestRow")[0].props.onClick();
  await settled();
  assert.deepEqual(own.sent, [
    ["DELETE", { relationshipId: "r1", action: "cancel", expectedVersion: 2 }],
  ]);
  assert.deepEqual(own.said, ["İstek geri çekildi."]);
});
