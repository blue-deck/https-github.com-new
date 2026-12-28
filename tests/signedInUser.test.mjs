import assert from "node:assert/strict";
import test from "node:test";
import { elif, mert, openDevice } from "./helpers/device.mjs";

const opened = (t, given) => {
  const device = openDevice(t, given);
  return { device, ...device.open("app/lib/signedInUser.ts") };
};

test("the stored session says at once who this is", (t) => {
  assert.equal(opened(t).signedInUser(), mert);
  assert.equal(opened(t, { user: "" }).signedInUser(), "");
});

test("everything that shows the account follows the sign-in", (t) => {
  const { device, show, useSignedInUser } = opened(t, { user: "" });
  const seen = show(() => useSignedInUser());
  assert.equal(seen.now, "");
  device.signIn(mert);
  assert.equal(seen.now, mert);
  device.signIn("");
  assert.equal(seen.now, "");
  seen.leave();
  device.signIn(mert);
  assert.equal(seen.now, "");
  assert.deepEqual(device.visited, []);
});

test("a page never changes from one account to another", (t) => {
  const { device, show, signedInUser, useSignedInUser } = opened(t);
  const seen = show(() => useSignedInUser());
  // Somebody else logs in in another window.
  device.signIn(elif);
  // The same news comes again whenever the window is opened.
  device.signIn(elif);
  assert.deepEqual(device.visited, ["reload"], "nobody is asked twice");
  assert.equal(seen.now, mert, "what is on this page is still from before");
  assert.equal(signedInUser(), mert);
  // Loaded anew, it belongs to the new account.
  assert.equal(device.open("app/lib/signedInUser.ts").signedInUser(), elif);
});

test("a page that was kept open goes on when its account is back", (t) => {
  const { device, signedInUser } = opened(t);
  assert.equal(signedInUser(), mert);
  device.signIn(elif);
  device.signIn(mert);
  assert.deepEqual(device.visited, ["reload"]);
  device.signIn(elif);
  assert.deepEqual(device.visited, ["reload", "reload"]);
  // The other one logs out: now nobody is logged in here.
  device.signIn("");
  assert.equal(signedInUser(), "");
});

test("who logs out in another window is logged out here at once", (t) => {
  const { device, signedInUser } = opened(t);
  assert.equal(signedInUser(), mert);
  // The news can be here before the other window has cleared its session away.
  device.report("SIGNED_OUT");
  assert.equal(signedInUser(), "");
  assert.deepEqual(device.visited, []);
});

test("a session that cannot be renewed at sea has not ended", (t) => {
  const { device, watchSignedInUser, signedInUser } = opened(t, {
    offline: true,
  });
  let changes = 0;
  assert.equal(signedInUser(), mert);
  watchSignedInUser(() => (changes += 1));
  // The sign-in service has no session to report until there is a connection.
  device.report("INITIAL_SESSION");
  assert.equal(signedInUser(), mert);
  assert.equal(changes, 0);
});
