/** What somebody can do after opening the link from the e-mail. */
export type Recovery = "ready" | "ask" | "expired" | "unreachable";

export type Saved = "saved" | "weak" | "expired" | "unsure" | "unreachable";

type Address = { search: string; hash: string };

/**
 * Looks at the link this page was opened with. One that has proved itself on
 * the way here goes straight on. One that is still unused waits for a person:
 * programs that look through e-mails open links as well.
 */
export async function openRecovery(address: Address): Promise<Recovery> {
  const { query, fragment } = partsOf(address);
  if (query.has("error") || fragment.has("error")) return "expired";
  const proof = readProof(address);
  if (proof?.accessToken) return confirmRecovery(address);
  if (proof || query.get("confirm") === "1") return "ask";
  // Opened again: what was proved before holds for a quarter of an hour.
  return answerOf(() => fetch(service, { cache: "no-store" }));
}

export function confirmRecovery(address: Address): Promise<Recovery> {
  const proof = readProof(address);
  return answerOf(() =>
    fetch("/api/auth/recovery/confirm", {
      method: "POST",
      cache: "no-store",
      ...(proof
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(proof),
          }
        : {}),
    }),
  );
}

export async function savePassword(password: string): Promise<Saved> {
  try {
    const { ok, status } = await fetch(service, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      cache: "no-store",
    });
    if (ok) return "saved";
    if (status === 400) return "weak";
    // The server had begun: nobody knows whether the password was changed.
    return status >= 500 ? "unsure" : "expired";
  } catch {
    return "unreachable";
  }
}

const service = "/api/auth/reset-password";

async function answerOf(ask: () => Promise<Response>): Promise<Recovery> {
  try {
    const { ok, status } = await ask();
    if (ok) return "ready";
    return status === 429 || status >= 500 ? "unreachable" : "expired";
  } catch {
    return "unreachable";
  }
}

function partsOf({ search, hash }: Address) {
  return {
    query: new URLSearchParams(search),
    fragment: new URLSearchParams(hash.replace(/^#/, "")),
  };
}

/** What the link proves, in exactly the shape the server accepts. */
function readProof(address: Address) {
  const { query, fragment } = partsOf(address);
  const only = (params: URLSearchParams, name: string) => {
    const values = params.getAll(name);
    return values.length === 1 ? values[0] : "";
  };
  const state = only(query, "state");
  const type = only(query, "type") || only(fragment, "type");
  if (type !== "recovery" || !/^[A-Za-z0-9_-]{43}$/.test(state)) return null;
  const tokenHash = only(query, "token_hash");
  const accessToken = only(fragment, "access_token");
  if (/^[a-f0-9]{64}$/i.test(tokenHash) && !accessToken) {
    return { state, type, tokenHash };
  }
  if (!tokenHash && accessToken.length >= 100 && accessToken.length <= 8_192) {
    return { state, type, accessToken };
  }
  return null;
}
