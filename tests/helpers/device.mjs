import { loadModule } from "./loadModule.mjs";
import { stage } from "./hooks.mjs";

export const site = "https://www.bluedeck.app";
export const mert = "11111111-1111-4111-8111-111111111111";
export const elif = "22222222-2222-4222-8222-222222222222";

/** Lets everything happen that does not wait for a clock. */
export async function settle() {
  for (let round = 0; round < 20; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** The stores a browser keeps for a site. */
export function deviceStores(fetchFile) {
  const stores = new Map();
  const full = (request) =>
    new URL(typeof request === "string" ? request : request.url, site).href;
  const store = (name) => {
    const kept = stores.get(name);
    return {
      match: async (request) => kept.get(full(request))?.clone(),
      async put(request, answer) {
        const copy = new Response(await answer.text(), {
          headers: answer.headers,
        });
        // What is stored again moves to the end.
        kept.delete(full(request));
        kept.set(full(request), copy);
      },
      async add(request) {
        const answer = await fetchFile(request);
        if (!answer.ok) throw new TypeError("Request failed");
        await this.put(request, answer);
      },
      delete: async (request) => kept.delete(full(request)),
      keys: async () => [...kept.keys()].map((url) => ({ url })),
    };
  };
  return {
    stores,
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      return store(name);
    },
    match: async (request, { cacheName }) =>
      stores.get(cacheName)?.get(full(request))?.clone(),
    has: async (name) => stores.has(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
  };
}

/**
 * A phone or computer with BlueDeck open. Change its fields at any time;
 * `signIn("")` signs out. `answer(address, options)` is the server.
 */
export function openDevice(t, given = {}) {
  const device = {
    user: mert,
    page: "/dashboard",
    build: "build-1",
    own: true,
    offline: false,
    worker: true,
    visible: true,
    /** When the pass of the session runs out. */
    expiresAt: Date.now() + 3_600_000,
    answer: () => Response.json({ ok: true }),
    loaded: [],
    requests: [],
    visited: [],
    ...given,
  };
  const heard = new Map();
  const events = {
    addEventListener(name, listener) {
      heard.set(name, (heard.get(name) || new Set()).add(listener));
    },
    removeEventListener: (name, listener) => heard.get(name)?.delete(listener),
  };
  const fetch = async (address, options = {}) => {
    device.requests.push(address);
    if (device.offline) throw new TypeError("Failed to fetch");
    return device.answer(address, options);
  };
  const caches = deviceStores(fetch);
  const browser = {
    fetch,
    caches,
    navigator: {
      get onLine() {
        return !device.offline;
      },
      serviceWorker: {
        get controller() {
          return device.worker ? {} : null;
        },
      },
    },
    document: {
      ...events,
      get visibilityState() {
        return device.visible ? "visible" : "hidden";
      },
      documentElement: {
        dataset: {
          get build() {
            return device.build;
          },
        },
      },
    },
    performance: {
      getEntriesByType: () => device.loaded.map((name) => ({ name })),
    },
    window: {
      ...events,
      caches,
      setInterval: () => 0,
      clearInterval() {},
      matchMedia: () => ({ matches: false }),
      localStorage: {
        getItem: (name) =>
          name === "bluedeck.own-device" ? (device.own ? "yes" : "no") : null,
      },
      location: {
        origin: site,
        search: "",
        get pathname() {
          return device.page;
        },
        replace: (address) => device.visited.push(address),
      },
    },
  };
  for (const [name, value] of Object.entries(browser)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() =>
      before
        ? Object.defineProperty(globalThis, name, before)
        : delete globalThis[name],
    );
  }

  const session = () =>
    device.user
      ? { access_token: `pass of ${device.user}`, user: { id: device.user } }
      : null;
  return Object.assign(device, {
    stores: caches.stores,
    /** Something the browser tells the page. */
    tell(name) {
      for (const listener of [...(heard.get(name) || [])]) listener();
    },
    /** Everything that is kept, as [store, addresses]. */
    kept: () =>
      [...caches.stores].map(([name, kept]) => [
        name,
        [...kept.keys()].map((url) => url.slice(site.length)),
      ]),
    /** Opens BlueDeck afresh; the browser and its memory stay the same. */
    open(path, mocks = {}) {
      const { react, show } = stage();
      const watching = [];
      device.signIn = (user) => {
        device.user = user;
        for (const listener of watching) listener("event", session());
      };
      /** What the sign-in service reports; the stored session stays. */
      device.report = (reported) => {
        for (const listener of watching) listener("event", reported);
      };
      const loaded = loadModule(path, {
        react,
        "app/lib/supabase.ts": {
          readPersistedSupabaseBrowserSession: () => ({
            expiresAt: device.expiresAt,
            userId: device.user,
          }),
          supabase: {
            auth: {
              getSession: async () => ({
                data: { session: session() },
                error: null,
              }),
              refreshSession: async () => ({
                data: { session: null },
                error: Object.assign(new Error("Session not found"), {
                  name: "AuthApiError",
                  status: 400,
                  code: "session_not_found",
                }),
              }),
              onAuthStateChange: (listener) => watching.push(listener),
            },
          },
        },
        ...mocks,
      });
      return { ...loaded, show };
    },
  });
}
