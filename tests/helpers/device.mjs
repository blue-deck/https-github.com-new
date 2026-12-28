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

/** What a site has written into the browser, as a plain object with texts. */
export function deviceStorage(kept = {}) {
  const storage = { ...kept };
  const methods = {
    getItem: (name) => storage[name] ?? null,
    setItem: (name, text) => void (storage[name] = String(text)),
    removeItem: (name) => void delete storage[name],
    key: (index) => Object.keys(storage)[index] ?? null,
  };
  for (const [name, value] of Object.entries(methods)) {
    Object.defineProperty(storage, name, { value });
  }
  Object.defineProperty(storage, "length", {
    get: () => Object.keys(storage).length,
  });
  return storage;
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
    /** What stays in the browser from one visit to the next. */
    storage: deviceStorage(),
    ...given,
  };
  const own = "bluedeck.own-device";
  Object.defineProperty(device.storage, own, {
    get: () => (device.own ? "yes" : "no"),
    configurable: true,
  });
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
        ...events,
        /** Comes once there is a worker, without one never. */
        ready: new Promise((resolve) => {
          let { worker } = device;
          const start = () => worker && resolve({ active: {} });
          Object.defineProperty(device, "worker", {
            get: () => worker,
            set(next) {
              worker = next;
              start();
            },
          });
          start();
        }),
        getRegistrations: async () => [],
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
      setTimeout: () => 0,
      clearTimeout() {},
      matchMedia: () => ({ matches: false, ...events }),
      localStorage: device.storage,
      location: {
        origin: site,
        search: "",
        hash: "",
        get pathname() {
          return device.page;
        },
        replace: (address) => device.visited.push(address),
        reload: () => device.visited.push("reload"),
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
    openStore: caches.open,
    /** Something the browser tells the page. */
    tell(name, event) {
      for (const listener of [...(heard.get(name) || [])]) listener(event);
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
      /** What the sign-in service reports; the stored session stays. */
      device.report = (event, reported = null) => {
        for (const listener of watching) listener(event, reported);
      };
      device.signIn = (user) => {
        device.user = user;
        device.report(user ? "SIGNED_IN" : "SIGNED_OUT", session());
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
