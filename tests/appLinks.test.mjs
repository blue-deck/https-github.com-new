import assert from "node:assert/strict";
import test from "node:test";
import { mert, openDevice } from "./helpers/device.mjs";

/** A page of a member in the app for iPhone, and where links lead from it. */
function inApp(t, given = {}) {
  const device = openDevice(t, given);
  const went = [];
  window.location.assign = (page) => went.push(["load", page]);
  // A tap on a link, as far as the bell needs one.
  document.body = { append() {} };
  document.createElement = () => {
    let tapped;
    return {
      addEventListener: (_, listener) => (tapped = listener),
      click: () => tapped({ preventDefault() {} }),
      remove() {},
    };
  };
  const { NotificationBell, show } = device.open(
    "app/components/NotificationBell.tsx",
    {
      "next/navigation": {
        usePathname: () => device.page,
        useRouter: () => ({ push: (page) => went.push(["go", page]) }),
      },
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language: "en" }),
      },
      "app/lib/devicePush.ts": { keepDevicePush: async () => {} },
      "app/lib/memberApi.ts": {
        memberApi: async () => ({}),
        reloadShownData: () => went.push(["reload"]),
        useMemberData: () => ({ data: undefined }),
      },
    },
  );
  const open = show(() => NotificationBell({ userId: mert }));
  return { open, went };
}

test("a link in another app leads to its page without losing this one", (t) => {
  const { went } = inApp(t);
  window.bluedeck.open("/yachts/y1/work?from=mail#r2", false);
  assert.deepEqual(went, [["go", "/yachts/y1/work?from=mail#r2"]]);
});

test("a link from an email is loaded: it does its work only once", (t) => {
  // The change of an address takes two, and the page of the first still stands.
  const { went } = inApp(t, { page: "/auth/confirm" });
  for (const link of [
    "/auth/confirm?token_hash=two",
    "/reset-password?token_hash=x",
    "/invitations/i1",
  ]) {
    went.length = 0;
    window.bluedeck.open(link, false);
    assert.deepEqual(went, [["load", link]]);
  }
});

test("the app learns whether news is being read this moment", (t) => {
  const { open, went } = inApp(t, { page: "/messages/c1" });
  assert.equal(window.bluedeck.news("/messages/c1"), true);
  assert.equal(window.bluedeck.news("/messages/c2"), false);
  assert.deepEqual(went, [["reload"], ["reload"]]);
  open.leave();
  assert.equal(window.bluedeck, undefined);
});
