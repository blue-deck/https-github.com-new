import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const list = "/api/notifications";
const overview = "/api/notifications/unread";
const settings = "/api/notifications/settings";
const alertId = "20000000-0000-4000-8000-00000000000a";

const device = (state) => ({
  "app/lib/devicePush.ts": { useDevicePush: () => state },
});
const ago = (days, hour = 9) => {
  const moment = new Date();
  moment.setDate(moment.getDate() - days);
  moment.setHours(hour, 5, 0, 0);
  // Early in the morning today has not reached this hour yet.
  return days ? moment.toISOString() : new Date().toISOString();
};
const entry = (id, change = {}) => ({
  id,
  kind: "crew_invited",
  facts: { name: "Kaan Demir", yacht: "M/Y Deniz", position: "Chef" },
  link: `/invitations/${id}`,
  at: ago(0),
  read: true,
  ...change,
});
const waiting = (change = {}) => ({
  notifications: 0,
  links: [],
  conversations: 0,
  language: "tr",
  ...change,
});

/** The switches on the page as [text, on or off, whether it can be used]. */
const switches = (html) =>
  [...html.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)]
    .filter(([, content]) => content.includes('role="switch"'))
    .map(([, content]) => [
      readable(content.match(/<strong>[\s\S]*?<\/strong>/)[0]),
      content.includes('checked=""'),
      !content.includes('disabled=""'),
    ]);

const notifications = (answers, { language = "tr", state = "on" } = {}) =>
  drawing({ language, answers, mocks: device(state) }).draw(
    "app/notifications/Notifications.tsx",
    "Notifications",
  );

test("the list says what happened, when, and what is new", () => {
  const html = notifications({
    [list]: {
      notifications: [
        entry(4, { read: false }),
        entry(3, { at: ago(1) }),
        entry(2, { at: ago(3), kind: "crew_removed" }),
        entry(1, { at: ago(9), kind: "team_accepted", link: "/dashboard" }),
      ],
      more: true,
    },
    [overview]: waiting({ notifications: 1 }),
  });
  const text = readable(html);
  assert.match(text, /Bugün Yata davet edildiniz .*Dün .*Daha eski /);
  assert.match(text, /Kaan Demir sizi mürettebatına davet ediyor/);
  // Only the unread one is marked, and it leads to what it is about.
  const rows = links(html).filter(([, address]) => address.includes("invit"));
  assert.deepEqual(
    rows.map(([content, address]) => [address, / Yeni$/.test(content)]),
    [
      ["/invitations/4", true],
      ["/invitations/3", false],
      ["/invitations/2", false],
    ],
  );
  // Older entries carry their day, the others the time.
  assert.equal(html.match(/<time /g).length, 4);
  assert.deepEqual(buttons(html), ["Daha fazla göster"]);
  assert.ok(
    links(html).some(([, address]) => address === "/settings/notifications"),
  );
});

test("unread conversations stand above the list and lead to the messages", () => {
  const answers = (conversations) => ({
    [list]: { notifications: [], more: false },
    [overview]: waiting({ conversations }),
  });
  const one = notifications(answers(1));
  assert.match(readable(one), /Yeni mesajınız var/);
  assert.ok(links(one).some(([, address]) => address === "/messages"));
  // Something is new after all.
  assert.doesNotMatch(readable(one), /Henüz bildiriminiz yok/);
  assert.match(
    readable(notifications(answers(3), { language: "en" })),
    /New messages from 3 people/,
  );
  assert.match(readable(notifications(answers(0))), /Henüz bildiriminiz yok/);
});

test("the list shows that it is loading or could not be loaded", () => {
  assert.match(notifications({}), /aria-busy="true"/);
  const { MemberApiError } = drawing();
  const failed = notifications({
    [list]: new MemberApiError(
      "Too many requests. Please wait and try again.",
      429,
      "rate_limited",
    ),
  });
  assert.equal(buttons(failed).length, 1);
  assert.doesNotMatch(readable(failed), /Henüz bildiriminiz yok/);
});

test("the offer for this device is there only while it makes sense", () => {
  const answers = {
    [list]: { notifications: [], more: false },
    [overview]: waiting(),
  };
  const offer = (state) => notifications(answers, { state });
  assert.deepEqual(buttons(offer("off")), ["Bildirimleri aç"]);
  assert.match(readable(offer("needs-install")), /Ana Ekrana Ekle/);
  assert.deepEqual(buttons(offer("needs-install")), []);
  for (const state of ["on", "checking", "blocked", "unsupported"]) {
    assert.deepEqual(buttons(offer(state)), [], state);
    assert.doesNotMatch(readable(offer(state)), /Anında|iPhone/, state);
  }
});

test("the bell counts notifications and conversations together", () => {
  const bell = (answer, language = "tr", userId = "someone") =>
    drawing({
      language,
      answers: answer ? { [overview]: answer } : {},
    }).draw("app/components/NotificationBell.tsx", "NotificationBell", {
      userId,
    });
  const some = bell(waiting({ notifications: 2, conversations: 1 }));
  assert.equal(readable(some), "3");
  assert.match(some, /aria-label="Bildirimler, 3 yeni"/);
  assert.match(some, /href="\/notifications"/);
  assert.equal(readable(bell(waiting({ notifications: 12 }))), "9+");
  assert.match(
    bell(waiting({ notifications: 12 }), "en"),
    /aria-label="Notifications, 12 new"/,
  );
  for (const quiet of [bell(waiting()), bell()]) {
    assert.equal(readable(quiet), "");
    assert.match(quiet, /aria-label="Bildirimler"/);
  }

  // Before the account is known nothing is asked: a visitor whose login has
  // ended would be sent to the login page.
  const visitor = drawing();
  visitor.draw("app/components/NotificationBell.tsx", "NotificationBell", {
    userId: "",
  });
  assert.deepEqual(visitor.requested, [null]);
});

const chosen = (change = {}) => ({
  topicsOff: ["yacht"],
  byEmail: true,
  sendsEmail: true,
  onThisDevice: true,
  jobAlerts: [],
  ...change,
});
const settingsPage = (
  answer,
  { role = "crew", state = "on", language = "tr" } = {},
) =>
  drawing({
    language,
    account: signedIn(role),
    answers: answer ? { [settings]: answer } : {},
    mocks: device(state),
  }).draw(
    "app/settings/notifications/NotificationSettingsPage.tsx",
    "NotificationSettingsPage",
  );

test("the settings show how and about what somebody is told", () => {
  assert.deepEqual(switches(settingsPage(chosen())), [
    ["Bu cihazda", true, true],
    ["E-posta ile", true, true],
    ["İş", true, true],
    ["Yat ve mürettebat", false, true],
    ["Mesajlar", true, true],
    ["Belgeler", true, true],
  ]);
  // Without a mail service there is nothing to choose.
  assert.doesNotMatch(
    readable(settingsPage(chosen({ sendsEmail: false }))),
    /E-posta ile/,
  );
  for (const [state, says] of [
    ["blocked", /engelliyor/],
    ["needs-install", /Ana Ekrana Ekle/],
    ["unsupported", /bildirim alamıyor/],
    ["checking", /Bu cihazda/],
  ]) {
    const html = settingsPage(chosen(), { state });
    assert.deepEqual(switches(html)[0], ["Bu cihazda", false, false], state);
    assert.match(readable(html), says);
  }
  assert.deepEqual(switches(settingsPage(chosen(), { state: "off" }))[0], [
    "Bu cihazda",
    false,
    true,
  ]);
});

test("saved searches are listed in words and can be removed", () => {
  const html = settingsPage(
    chosen({
      jobAlerts: [
        { id: alertId, search: "position=Chef&location=G%C3%B6cek" },
        { id: `${alertId}b`, search: "" },
      ],
    }),
  );
  assert.match(readable(html), /Yeni ilan uyarıları .*Şef · Göcek .*Bütün il/);
  assert.deepEqual(buttons(html), ["Kaldır", "Kaldır"]);

  assert.match(readable(settingsPage(chosen())), /Yeni ilanları haber ver/);
  // An owner does not look for work.
  assert.doesNotMatch(
    readable(settingsPage(chosen(), { role: "owner" })),
    /ilan uyarıları/,
  );
});

test("a search is described with everything that was chosen", () => {
  const { jobSearchLabel } = loadModule("app/jobs/jobSearchLabel.ts");
  const search =
    "q=refit&position=Chef&department=Galley&location=G%C3%B6cek" +
    "&candidateType=couple&candidateType=team&yachtFlag=TR&lengthMin=30" +
    "&salaryCurrency=EUR&salaryPeriod=month&salaryMin=3000";
  const turkish = jobSearchLabel(search, "tr");
  for (const part of [
    "“refit”",
    "Şef",
    "Göcek",
    "Çift veya ekip",
    "Türkiye",
    "30 m ve üzeri",
    "3.000",
  ]) {
    assert.ok(turkish.includes(part), `${part}: ${turkish}`);
  }
  // Couple and team are one choice for the reader.
  assert.equal(turkish.split("Çift veya ekip").length, 2);
  assert.equal(jobSearchLabel("lengthMax=30", "en"), "up to 30 m");
  assert.equal(jobSearchLabel("lengthMin=30&lengthMax=40", "en"), "30–40 m");
  assert.equal(jobSearchLabel("", "en"), "Every job post");
});

test("the job page offers to tell about new posts", () => {
  const { parsePublicJobSearchParams } = loadModule(
    "app/lib/publicJobSearch.ts",
  );
  const { publicJobSearchTaxonomy } = loadModule(
    "app/lib/publicJobSearchConfig.ts",
  );
  const { filters } = parsePublicJobSearchParams(
    // The order of the list makes no difference for a new post.
    new URLSearchParams("position=Chef&sort=start_soonest"),
    publicJobSearchTaxonomy,
  );
  const button = (account, answer, search = filters) => {
    const page = drawing({
      language: "tr",
      account,
      answers: answer ? { [settings]: answer } : {},
      mocks: device("on"),
    });
    const html = page.draw("app/jobs/JobAlertButton.tsx", "JobAlertButton", {
      filters: search,
    });
    return { html, texts: buttons(html), requested: page.requested };
  };

  const visitor = button(null);
  assert.deepEqual(visitor.texts, ["Yeni ilanları haber ver"]);
  assert.deepEqual(visitor.requested, [null]);

  const off = button(signedIn("crew"), chosen());
  assert.deepEqual(off.texts, ["Yeni ilanları haber ver"]);
  assert.match(off.html, /aria-pressed="false"/);
  const on = button(
    signedIn("captain"),
    chosen({ jobAlerts: [{ id: alertId, search: "position=Chef" }] }),
  );
  assert.deepEqual(on.texts, ["Yeni ilanlar haber veriliyor"]);
  assert.match(on.html, /aria-pressed="true"/);
  // The keyboard of a phone adds a space; the search is still the same.
  const typed = button(
    signedIn("crew"),
    chosen({
      jobAlerts: [{ id: alertId, search: "q=yat+refit&position=Chef" }],
    }),
    { ...filters, query: " yat  refit " },
  );
  assert.deepEqual(typed.texts, ["Yeni ilanlar haber veriliyor"]);

  assert.deepEqual(button(signedIn("owner")).texts, []);
  assert.deepEqual(button({ status: "checking" }).texts, []);
});

test("an administrator sees whether e-mails go out", () => {
  const address = "/api/admin/mail-service";
  const page = (answer) =>
    drawing({
      language: "tr",
      account: signedIn("owner"),
      answers: { [address]: answer },
    }).draw("app/admin/mail-service/MailServicePage.tsx", "MailServicePage");
  const off = page({ active: false });
  assert.match(readable(off), /Şu anda e-posta gönderilmiyor/);
  assert.deepEqual(buttons(off), ["Dene ve aç"]);
  // The key is as private as a password.
  assert.match(off, /<input[^>]*type="password"/);
  assert.match(off, /autoComplete="off"|autocomplete="off"/);

  const on = page({ active: true });
  assert.match(readable(on), /E-postalar gönderiliyor/);
  assert.ok(buttons(on).includes("Göndermeyi durdur"));

  const { MemberApiError } = drawing();
  const denied = page(new MemberApiError("No", 403, "administrator_only"));
  assert.match(readable(denied), /yöneticileri içindir/);
  assert.deepEqual(buttons(denied), []);
});
