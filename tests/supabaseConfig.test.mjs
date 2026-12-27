import assert from "node:assert/strict";
import test from "node:test";
import {
  BLUEDECK_SUPABASE_URL,
  resolveSupabaseUrl,
} from "../app/lib/supabaseConfig.ts";

test("normalizes the reviewed BlueDeck Supabase origin", () => {
  assert.equal(resolveSupabaseUrl(BLUEDECK_SUPABASE_URL), BLUEDECK_SUPABASE_URL);
  assert.equal(
    resolveSupabaseUrl(`${BLUEDECK_SUPABASE_URL}/`),
    BLUEDECK_SUPABASE_URL,
  );
});

test("never forwards credentials to an unexpected Supabase origin", () => {
  for (const configuredUrl of [
    undefined,
    "",
    "https://onftgqrmmpvvwgxxzywo.supabase.co",
    "https://attacker.example",
    "https://onftggrmmpvvwgxxzywo.supabase.co.attacker.example",
    "https://user:password@onftggrmmpvvwgxxzywo.supabase.co",
    "http://onftggrmmpvvwgxxzywo.supabase.co",
    "https://onftggrmmpvvwgxxzywo.supabase.co/rest/v1",
    "https://onftggrmmpvvwgxxzywo.supabase.co?redirect=attacker.example",
  ]) {
    assert.equal(resolveSupabaseUrl(configuredUrl), BLUEDECK_SUPABASE_URL);
  }
});

test("accepts a loopback backend only while developing", () => {
  const environment = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "development";
    assert.equal(
      resolveSupabaseUrl("http://127.0.0.1:54321"),
      "http://127.0.0.1:54321",
    );
    for (const configuredUrl of [
      "http://127.0.0.1:54321/rest/v1",
      "http://user:password@127.0.0.1:54321",
      "http://127.0.0.1.attacker.example",
      "http://192.168.1.20:54321",
      "https://attacker.example",
    ]) {
      assert.equal(resolveSupabaseUrl(configuredUrl), BLUEDECK_SUPABASE_URL);
    }

    process.env.NODE_ENV = "production";
    assert.equal(
      resolveSupabaseUrl("http://127.0.0.1:54321"),
      BLUEDECK_SUPABASE_URL,
    );
  } finally {
    if (environment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = environment;
  }
});
