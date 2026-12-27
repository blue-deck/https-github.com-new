import assert from "node:assert/strict";
import test from "node:test";
import { activeExpiryAlerts, isUrgentExpiry } from "../app/lib/expiryAlerts.ts";

const now = new Date(2026, 11, 27, 12);
const document = (id, expiry_date) => ({ id, title: id, expiry_date });
const resolved = (source_id, expiry_date) => ({
  id: `alert-${source_id}`,
  source_type: "document",
  source_id,
  status: "resolved",
  expiry_date,
});

test("expiring documents are listed soonest first with the right urgency", () => {
  const alerts = activeExpiryAlerts(
    [
      document("later", "2027-02-25"),
      document("expired", "2026-12-22"),
      document("critical", "2027-01-05"),
      document("warning", "2027-01-20"),
      document("far away", "2028-01-01"),
      document("no date", null),
    ],
    [],
    now,
  );
  assert.deepEqual(
    alerts.map((alert) => [alert.title, alert.level]),
    [
      ["expired", "expired"],
      ["critical", "critical"],
      ["warning", "warning"],
      ["later", "normal"],
    ],
  );
  assert.equal(alerts.filter(isUrgentExpiry).length, 2);
});

test("a resolved alert disappears everywhere until the document gets a new date", () => {
  const saved = [resolved("insurance", "2027-01-05")];
  assert.deepEqual(
    activeExpiryAlerts([document("insurance", "2027-01-05")], saved, now),
    [],
  );
  assert.equal(
    activeExpiryAlerts([document("insurance", "2027-01-10")], saved, now).length,
    1,
  );
});

test("records without a document stay until they are resolved", () => {
  const crewAlert = {
    id: "crew-1",
    title: "Passport",
    source_type: "crew",
    status: "active",
    expiry_date: "2027-01-02",
  };
  assert.equal(activeExpiryAlerts([], [crewAlert], now).length, 1);
  assert.equal(
    activeExpiryAlerts([], [{ ...crewAlert, status: "resolved" }], now).length,
    0,
  );
});
