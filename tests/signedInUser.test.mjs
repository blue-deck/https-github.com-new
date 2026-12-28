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
  device.signIn(elif);
  assert.equal(seen.now, elif);
  device.signIn("");
  assert.equal(seen.now, "");
  seen.leave();
  device.signIn(mert);
  assert.equal(seen.now, "");
});

test("a session that cannot be renewed at sea has not ended", (t) => {
  const { device, watchSignedInUser, signedInUser } = opened(t, {
    offline: true,
  });
  let changes = 0;
  assert.equal(signedInUser(), mert);
  watchSignedInUser(() => (changes += 1));
  // The sign-in service has no session to report until there is a connection.
  device.report(null);
  assert.equal(signedInUser(), mert);
  assert.equal(changes, 0);
});
