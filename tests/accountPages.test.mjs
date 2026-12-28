import assert from "node:assert/strict";
import test from "node:test";
import { buttons, drawing, links, readable } from "./helpers/drawing.mjs";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { accountTypeObstacles } = loadModule("app/lib/accountSettings.ts");
const { isStrongPassword, meetsPasswordRule } = loadModule(
  "app/lib/passwordRules.ts",
);

const noTies = {
  yachts: 0,
  openJobPosts: 0,
  yachtsOnBoard: 0,
  openApplications: 0,
  teamLinks: 0,
};
const busy = {
  yachts: 1,
  openJobPosts: 2,
  yachtsOnBoard: 1,
  openApplications: 3,
  teamLinks: 1,
};
const crew = {
  name: "Elif Şahin Kaya",
  email: "elif@example.invalid",
  newEmail: null,
  role: "crew",
  position: "Chief Steward/ess",
  ties: noTies,
};

test("an account only gives up what its new type cannot have", () => {
  const board = ["yachtsOnBoard", "openApplications", "teamLinks"];
  const yachts = ["yachts", "openJobPosts"];
  for (const [from, to, expected] of [
    ["crew", "crew", []],
    // A captain does both.
    ["crew", "captain", []],
    ["owner", "captain", []],
    ["owner", "management", []],
    ["crew", "owner", board],
    ["captain", "management", board],
    ["captain", "crew", yachts],
    ["owner", "crew", yachts],
  ]) {
    const name = `${from} to ${to}`;
    assert.deepEqual(accountTypeObstacles(from, to, busy), expected, name);
    assert.deepEqual(accountTypeObstacles(from, to, noTies), [], name);
  }
  assert.deepEqual(
    accountTypeObstacles("crew", "owner", { ...noTies, teamLinks: 1 }),
    ["teamLinks"],
  );
});

test("a password follows the rules of the sign-in service", () => {
  assert.equal(isStrongPassword("Aegean-7"), true);
  for (const weak of [
    "Aegea-7",
    "aegean-7",
    "AEGEAN-7",
    "Aegean-x",
    "Aegean77",
    "",
  ]) {
    assert.equal(isStrongPassword(weak), false, weak);
  }
  // It counts bytes, so other letters take up more of the 72.
  assert.equal(meetsPasswordRule("a".repeat(72), "length"), true);
  assert.equal(meetsPasswordRule("a".repeat(73), "length"), false);
  assert.equal(meetsPasswordRule("ş".repeat(36), "length"), true);
  assert.equal(meetsPasswordRule("ş".repeat(37), "length"), false);
});

const away = Object.assign(new Error("Failed to fetch"), {
  name: "AuthRetryableFetchError",
  status: 0,
});

/** A link from an e-mail, with what the sign-in service makes of it. */
function open(
  address,
  {
    amr = ["otp"],
    session = {},
    fail = false,
    problem = new Error("expired"),
    claimsProblem = null,
  } = {},
) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  const calls = [];
  const answer = (data) =>
    fail ? { data: {}, error: problem } : { data, error: null };
  const auth = {
    verifyOtp: async (proof) => (
      calls.push(["verifyOtp", proof]),
      answer({ session })
    ),
    exchangeCodeForSession: async (code) => (
      calls.push(["exchange", code]),
      answer({ redirectType: "signup" })
    ),
    setSession: async (tokens) => (
      calls.push(["setSession", tokens]),
      answer({})
    ),
    getSession: async () => ({ data: { session: { access_token: "proof" } } }),
    getClaims: async () => ({
      data: { claims: { amr: amr.map((method) => ({ method })) } },
      error: claimsProblem,
    }),
    signOut: async (options) => calls.push(["signOut", options]),
  };
  const { confirmLink } = loadModule("app/[lang]/auth/confirm/emailLink.ts", {
    "@supabase/supabase-js": {
      createClient: (_url, _key, options) => {
        // The login of this browser is neither read nor replaced.
        assert.deepEqual(options.auth, {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        });
        return { auth };
      },
    },
  });
  const [search, hash = ""] = address.split("#");
  return confirmLink({ search, hash: hash && `#${hash}` }).then((result) => ({
    ...result,
    calls,
  }));
}
const signedOut = ["signOut", { scope: "local" }];

test("the link of a new account opens it once and logs nobody in", async () => {
  const opened = await open(
    "?next=/jobs#access_token=a&refresh_token=r&type=signup",
  );
  assert.equal(opened.outcome, "activated");
  assert.equal(opened.next, "/jobs");
  assert.deepEqual(opened.calls, [
    ["setSession", { access_token: "a", refresh_token: "r" }],
    signedOut,
  ]);

  const byHash = await open("?token_hash=t&type=signup");
  assert.equal(byHash.outcome, "activated");
  assert.deepEqual(byHash.calls[0], [
    "verifyOtp",
    { token_hash: "t", type: "signup" },
  ]);

  const byCode = await open("?code=c&type=signup", { amr: ["email/signup"] });
  assert.equal(byCode.outcome, "activated");
});

test("nothing but the link of a new account opens an account", async () => {
  for (const [address, options] of [
    ["?token_hash=t&type=signup", { fail: true }],
    ["?token_hash=t&type=signup", { amr: ["recovery"] }],
    ["?token_hash=t&type=signup", { amr: ["otp", "password"] }],
    ["?token_hash=t&type=recovery", {}],
    ["?token_hash=t", {}],
    ["#error=access_denied&error_code=otp_expired&sb=", {}],
    ["", {}],
  ]) {
    assert.equal(
      (await open(address, options)).outcome,
      "link_expired",
      address,
    );
  }
});

test("a sign-in service that is away says nothing about the link", async () => {
  const outcome = async (address, options) =>
    (await open(`?next=/jobs&${address}`, options)).outcome;
  for (const address of [
    "token_hash=t&type=signup",
    "code=c&type=signup",
    "x=1#access_token=a&refresh_token=r&type=signup",
    "token_hash=t&type=email_change",
    "for=email#access_token=a&refresh_token=r&type=email_change",
  ]) {
    const lost = { fail: true, problem: away };
    assert.equal(await outcome(address, lost), "unreachable", address);
    assert.match(await outcome(address, { fail: true }), /link_expired$/);
  }
  assert.equal(
    await outcome("token_hash=t&type=signup", { claimsProblem: away }),
    "unreachable",
  );
  const { next } = await open("?next=/jobs&token_hash=t&type=signup", {
    fail: true,
    problem: away,
  });
  assert.equal(next, "/jobs");
});

test("after a lost connection the same link can be tried again", async (t) => {
  const asked = [];
  const addresses = [];
  const answers = [
    { outcome: "unreachable", next: "/jobs" },
    { outcome: "unreachable", next: "/jobs" },
    { outcome: "activated", next: "/jobs" },
  ];
  globalThis.window = {
    location: {
      search: "?token_hash=t",
      hash: "#x",
      pathname: "/auth/confirm",
    },
    history: { replaceState: (_state, _title, to) => addresses.push(to) },
  };
  t.after(() => {
    delete globalThis.window;
  });
  const { react, show } = stage();
  const { ConfirmLink } = loadModule(
    "app/[lang]/auth/confirm/ConfirmLink.tsx",
    {
      react,
      "next/link": { __esModule: true, default: "a" },
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language: "en" }),
      },
      "app/[lang]/auth/confirm/emailLink.ts": {
        confirmLink: async (link) => (asked.push(link), answers.shift()),
      },
    },
  );
  const page = show(() => ConfirmLink());
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const said = () => page.now.props.children.props.children.props;
  await settle();
  assert.deepEqual(addresses, ["/auth/confirm"]);
  assert.equal(said().title, "BlueDeck cannot be reached");
  for (let time = 0; time < 2; time += 1) {
    const { props } = said().action;
    assert.equal(props.children, "Try again");
    assert.equal(props.pending, false);
    props.onClick();
    assert.equal(said().action.props.pending, true);
    await settle();
  }
  assert.equal(said().title, "Your account is active");
  assert.equal(said().action.props.href, "/login?next=%2Fjobs");
  assert.deepEqual(
    asked,
    Array(3).fill({ search: "?token_hash=t", hash: "#x" }),
  );
});

test("a new address works once both links were opened", async () => {
  const back = "?next=/settings&for=email";
  const first = await open(
    `${back}#message=Confirmation+link+accepted.+Please+proceed&sb=`,
  );
  assert.equal(first.outcome, "email_half");
  assert.equal(first.next, "/settings");
  assert.deepEqual(first.calls, []);

  const second = await open(
    `${back}#access_token=a&refresh_token=r&type=email_change`,
  );
  assert.equal(second.outcome, "email_changed");
  assert.deepEqual(second.calls.at(-1), signedOut);

  const hash = `${back}&token_hash=t&type=email_change`;
  assert.equal((await open(hash, { session: null })).outcome, "email_half");
  assert.equal((await open(hash)).outcome, "email_changed");
  for (const address of [`${back}#error=access_denied&sb=`, back]) {
    assert.equal((await open(address)).outcome, "email_link_expired");
  }
  assert.equal(
    (await open(hash, { fail: true })).outcome,
    "email_link_expired",
  );
});

test("a link never leads to another site", async () => {
  const { next } = await open(
    "?next=https://evil.example&token_hash=t&type=signup",
  );
  assert.equal(next, "/dashboard");
});

const settings = (language, answer, old = false) =>
  drawing({ language, old, answers: { "/api/account": answer } }).draw(
    "app/[lang]/settings/AccountSettings.tsx",
    "AccountSettings",
  );

test("the settings show the account in the member's language", () => {
  const turkish = settings("tr", crew);
  assert.match(
    readable(turkish),
    /Ayarlar Hesap Ad ve soyad Elif Şahin Kaya E-posta adresi elif@example\.invalid Hesap türü Mürettebat · /,
  );
  assert.doesNotMatch(turkish, /Chief Steward|Yeni adresi onaylayın/);
  assert.match(readable(turkish), /Güvenlik Şifre Şifreyi değiştir/);
  // Each part opens on its own; nothing on the page has to be saved.
  assert.ok(!buttons(turkish).some((text) => /kaydet/i.test(text)));

  const english = readable(
    settings("en", { ...crew, newEmail: "n@x.invalid" }),
  );
  assert.match(english, /Confirm the new address/);
  assert.match(english, /Account type Crew · Chief Steward\/ess/);
});

test("an account type from an earlier visit is not changed", () => {
  const type = /^Account type/;
  assert.ok(buttons(settings("en", crew)).some((text) => type.test(text)));
  const old = settings("en", crew, true);
  assert.ok(!buttons(old).some((text) => type.test(text)));
  assert.match(readable(old), /Account type Crew · Chief Steward/);
  // What is changed on its own can be changed at any time.
  assert.ok(buttons(old).some((text) => /^Name and surname/.test(text)));
});

test("a captain whose position is captain reads it only once", () => {
  const html = settings("en", {
    ...crew,
    role: "captain",
    position: "Captain",
  });
  assert.match(readable(html), /Account type Captain Language/);
});

const typeDialog = (account, language = "en") =>
  drawing({ language }).draw(
    "app/[lang]/settings/AccountTypeDialog.tsx",
    "AccountTypeDialog",
    { account, onClose() {}, onChanged() {} },
  );

test("the account types explain themselves", () => {
  const html = typeDialog(crew);
  const radios = html.match(/<input[^>]*type="radio"[^>]*>/g) || [];
  assert.equal(radios.length, 4);
  assert.equal(radios.filter((radio) => /checked/.test(radio)).length, 1);
  // Nothing was changed yet.
  assert.match(html, /<button[^>]*type="submit"[^>]*disabled/);
  // The position is offered under the name it is listed by.
  assert.match(html, /<option value="Chief Steward\/ess" selected="">/);
});

test("another account type says what becomes of the profile", () => {
  const says = (from, to) => {
    const { react, show } = stage();
    const { AccountTypeDialog } = loadModule(
      "app/[lang]/settings/AccountTypeDialog.tsx",
      {
        react,
        "app/components/LanguageProvider.tsx": {
          useLanguage: () => ({ language: "en" }),
        },
        "app/lib/supabase.ts": { supabase: {} },
      },
    );
    const dialog = show(() =>
      AccountTypeDialog({
        account: { ...crew, role: from },
        onClose() {},
        onChanged() {},
      }),
    );
    const all = (node) =>
      Array.isArray(node)
        ? node.flatMap(all)
        : node?.props
          ? [node, ...all(node.props.children)]
          : [];
    all(dialog.now)
      .find(({ props }) => props.options)
      .props.onChange(to);
    const note = all(dialog.now).find(({ props }) => props.tone === "info");
    return note?.props.children;
  };
  assert.match(says("owner", "crew"), /find in Find Crew.*Your photo/);
  assert.match(says("management", "captain"), /find in Find Crew/);
  assert.match(says("crew", "owner"), /nobody sees them/);
  assert.equal(says("crew", "captain"), undefined);
  assert.equal(says("owner", "management"), undefined);
});

test("a new address that waits can be asked for again", () => {
  const dialog = (waiting) =>
    drawing().draw("app/[lang]/settings/EmailDialog.tsx", "EmailDialog", {
      email: crew.email,
      waiting,
      onClose() {},
      onChanged() {},
    });
  const form = dialog(null);
  assert.match(readable(form), /Now: elif@example\.invalid/);
  assert.match(form, /type="email"/);

  const waiting = dialog("new@example.invalid");
  assert.match(
    readable(waiting),
    /Open the links in both mailboxes We wrote to elif@example\.invalid and to new@example\.invalid\./,
  );
  for (const action of ["Use another address", "Send again", "Done"]) {
    assert.ok(buttons(waiting).includes(action), action);
  }
});

test("a new password asks for the present one and shows the rules", () => {
  const html = drawing({ language: "tr" }).draw(
    "app/[lang]/settings/PasswordDialog.tsx",
    "PasswordDialog",
    { email: crew.email, onClose() {} },
  );
  for (const use of ["username", "current-password", "new-password"]) {
    assert.match(html, new RegExp(`autoComplete="${use}"`, "i"), use);
  }
  assert.match(readable(html), /8–72 karakter/);
  assert.deepEqual(links(html), [
    ["Şifrenizi unuttunuz mu?", "/forgot-password"],
  ]);
  // The code is only asked for when the sign-in service wants one.
  assert.doesNotMatch(html, /one-time-code/);
});

const photo = (number, onProfile) => ({
  id: `90000000-0000-4000-8000-00000000000${number}`,
  url: `/api/photos/photo-${number}`,
  onProfile,
});

const gallery = (language, photos) => {
  const page = drawing({
    language,
    answers: {
      "/api/crew/photos":
        photos instanceof Error
          ? photos
          : { profileId: "p", crewId: "55DF22F1", photos },
    },
  });
  return page.draw("app/[lang]/my-blue/MyPhotos.tsx", "MyPhotos");
};

test("the photos say who sees them", () => {
  const html = gallery("tr", [photo(1, true), photo(2, true), photo(3, false)]);
  assert.match(readable(html), /Fotoğraflarım/);
  assert.match(readable(html), /Profilinizde 2 \/ 4/);
  assert.match(
    readable(html),
    /Yalnızca CV’nizde Bunları, başvurduğunuz işverenler CV’nizle birlikte görür\./,
  );
  assert.deepEqual(
    buttons(html).filter((text) => /fotoğraf$/.test(text)),
    ["1. fotoğraf", "2. fotoğraf", "3. fotoğraf"],
  );
});

test("an empty gallery invites to add the first photo", () => {
  const html = gallery("en", []);
  assert.match(readable(html), /No photos yet/);
  assert.deepEqual(buttons(html), ["Add photo"]);
  // The groups only appear with the first photo.
  assert.doesNotMatch(readable(html), /On your profile/);
});

test("an account without a profile is told what photos are for", () => {
  const page = drawing();
  const html = gallery(
    "en",
    new page.MemberApiError(
      "Only crew and captain accounts.",
      403,
      "crew_only",
    ),
  );
  assert.match(readable(html), /Photos are for crew and captains/);
});

test("a photo offers only what can be done with it", () => {
  const offered = (props) =>
    buttons(
      drawing().draw("app/[lang]/my-blue/PhotoDialog.tsx", "PhotoDialog", {
        label: "Photo 1",
        first: false,
        full: false,
        onClose() {},
        onChanged() {},
        ...props,
      }),
    ).filter((text) => text !== "Close");

  assert.deepEqual(offered({ photo: photo(1, true), first: true }), [
    "Take off profile",
    "Delete",
  ]);
  assert.deepEqual(offered({ photo: photo(2, true) }), [
    "Make first",
    "Take off profile",
    "Delete",
  ]);
  assert.deepEqual(offered({ photo: photo(3, false) }), [
    "Show on profile",
    "Delete",
  ]);
});
