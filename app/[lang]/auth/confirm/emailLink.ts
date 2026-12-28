import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasValidSignupProofAmr } from "../../../lib/activeBearerClaims";
import { isAuthServiceFailure } from "../../../lib/authSessionErrors";
import { safeInternalPath } from "../../../lib/site";
import { resolveSupabaseUrl } from "../../../lib/supabaseConfig";

/** Where somebody stands after opening a link from an e-mail. */
export type ConfirmResult = {
  outcome:
    | "activated"
    | "link_expired"
    | "email_half"
    | "email_changed"
    | "email_link_expired"
    | "unreachable";
  /** Where to go from here. */
  next: string;
};

/**
 * Uses the link this page was opened with. What it proves is thrown away
 * afterwards: opening an e-mail never logs anybody in.
 */
export async function confirmLink(address: {
  search: string;
  hash: string;
}): Promise<ConfirmResult> {
  const query = new URLSearchParams(address.search);
  const fragment = new URLSearchParams(address.hash.replace(/^#/, ""));
  const only = (params: URLSearchParams, name: string) => {
    const values = params.getAll(name);
    return values.length === 1 ? values[0] : "";
  };
  const next = safeInternalPath(query.get("next"));
  const type = only(query, "type") || only(fragment, "type");
  const forEmail = type === "email_change" || query.get("for") === "email";
  const failed: ConfirmResult = {
    outcome: forEmail ? "email_link_expired" : "link_expired",
    next,
  };
  if (query.has("error") || fragment.has("error")) return failed;

  const proof = {
    tokenHash: only(query, "token_hash"),
    code: only(query, "code"),
    accessToken: only(fragment, "access_token"),
    refreshToken: only(fragment, "refresh_token"),
  };
  try {
    if (!forEmail) {
      if (type !== "signup") return failed;
      return (await confirmSignup(proof))
        ? { outcome: "activated", next }
        : failed;
    }
    // After the first of the two links there is only a message, no session.
    if (!proof.accessToken && !proof.tokenHash) {
      return fragment.has("message") || query.has("message")
        ? { outcome: "email_half", next }
        : failed;
    }
    return { outcome: await confirmEmailChange(proof), next };
  } catch (error) {
    // Without an answer nobody knows about the link: it can still be good.
    return isAuthServiceFailure(error)
      ? { outcome: "unreachable", next }
      : failed;
  }
}

type Proof = {
  tokenHash: string;
  code: string;
  accessToken: string;
  refreshToken: string;
};

async function confirmSignup(proof: Proof) {
  const client = temporaryClient();
  let flow: "implicit_or_token_hash" | "pkce" = "implicit_or_token_hash";
  if (proof.tokenHash) {
    const { error } = await client.auth.verifyOtp({
      token_hash: proof.tokenHash,
      type: "signup",
    });
    if (error) throw error;
  } else if (proof.code) {
    flow = "pkce";
    const { data, error } = await client.auth.exchangeCodeForSession(
      proof.code,
    );
    if (error) throw error;
    const { redirectType } = data as { redirectType?: string | null };
    if (redirectType !== "signup") return false;
  } else {
    await openSession(client, proof);
  }

  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session) return false;
  const { data, error } = await client.auth.getClaims(session.access_token);
  if (error) throw error;
  const amr = data?.claims?.amr;
  await client.auth.signOut({ scope: "local" });
  return hasValidSignupProofAmr(Array.isArray(amr) ? amr : [], flow);
}

async function confirmEmailChange(proof: Proof) {
  const client = temporaryClient();
  if (proof.tokenHash) {
    const { data, error } = await client.auth.verifyOtp({
      token_hash: proof.tokenHash,
      type: "email_change",
    });
    if (error) throw error;
    if (!data.session) return "email_half";
  } else {
    await openSession(client, proof);
  }
  await client.auth.signOut({ scope: "local" });
  return "email_changed";
}

async function openSession(client: SupabaseClient, proof: Proof) {
  const { error } = await client.auth.setSession({
    access_token: proof.accessToken,
    refresh_token: proof.refreshToken,
  });
  if (error) throw error;
}

/** Keeps nothing in the browser and leaves a present login untouched. */
function temporaryClient() {
  return createClient(
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}
