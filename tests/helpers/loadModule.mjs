import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const requireDependency = createRequire(import.meta.url);
const root = new URL("../../", import.meta.url);

/** Next.js brings a newer React, which can also show how a page changes. */
export const React = {
  ...requireDependency("react"),
  ViewTransition: ({ children }) => children,
};

/** A stylesheet: every class is called what it is called in the source. */
const classNames = {
  __esModule: true,
  default: new Proxy({}, { get: (_, name) => name }),
};

const unlessMocked = {
  // Failures are written down in the database too; tests look at the log.
  "app/lib/siteErrorStore.ts": { saveSiteError: async () => {} },
  // Nobody has to wait for an answer that must not come too early.
  "app/lib/evenAnswerTime.ts": { evenAnswerTime: (work) => work() },
  // Outside Next.js there are no prepared pages; see tests/homePage.
  "next/cache": { revalidatePath: () => {} },
};

/**
 * Loads an app module in Node the way the bundler would, following its own
 * imports. `mocks` replaces a package or a project path with a given object.
 */
export function loadModule(path, given = {}) {
  const mocks = { ...unlessMocked, ...given };
  const cache = new Map();

  function load(file) {
    if (cache.has(file.href)) return cache.get(file.href).exports;
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
      fileName: file.pathname,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    const loaded = { exports: {} };
    cache.set(file.href, loaded);

    const requireLocal = (specifier) => {
      if (specifier === "server-only") return {};
      if (Object.hasOwn(mocks, specifier)) return mocks[specifier];
      if (specifier === "react") return React;
      if (!specifier.startsWith(".")) return requireDependency(specifier);
      const resolved = [
        new URL(`${specifier}.ts`, file),
        new URL(`${specifier}.tsx`, file),
        new URL(specifier, file),
      ].find(
        (candidate) =>
          existsSync(candidate) && !candidate.pathname.endsWith("/"),
      );
      assert.ok(resolved, `Cannot resolve ${specifier} from ${file.pathname}`);
      const relative = resolved.pathname.slice(root.pathname.length);
      if (Object.hasOwn(mocks, relative)) return mocks[relative];
      if (relative.endsWith(".css")) return classNames;
      return load(resolved);
    };

    new Function("require", "module", "exports", compiled)(
      requireLocal,
      loaded,
      loaded.exports,
    );
    return loaded.exports;
  }

  return load(new URL(path, root));
}

/** The sign-in every request of these tests comes from. */
export const memberSession = "70000000-0000-4000-8000-0000000000aa";

/**
 * Lets an API route run as the member whose id is sent as the bearer token.
 * Everything between the request and the database stays real.
 */
export function signedInMocks(database, account = {}) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  return {
    "@supabase/supabase-js": { createClient: () => database },
    "app/lib/activeBearerServer.ts": {
      authenticateActiveBearer: async ({ token }) => ({
        ok: true,
        user: { id: token, email: "member@example.invalid", ...account },
        claims: { sub: token, session_id: memberSession },
      }),
    },
    "app/lib/requestRateLimitServer.ts": {
      consumeRequestRateLimit: () => ({ allowed: true }),
    },
    // Tells other people once the answer is out; see tests/deliveries.
    "app/lib/deliveriesServer.ts": {
      deliverSoon: (service) => (service.rounds = (service.rounds || 0) + 1),
    },
  };
}

/**
 * A request to one of BlueDeck's own addresses. `body` is a form, or data to
 * send as JSON; `origin` the site whose page it comes from.
 */
export function memberRequest(
  method,
  { userId, body, query = "", origin = "https://www.bluedeck.app" } = {},
) {
  const isForm = body instanceof FormData;
  const request = new Request(`https://www.bluedeck.app/api/test${query}`, {
    method,
    headers: {
      ...(userId ? { Authorization: `Bearer ${userId}` } : {}),
      // Browsers name the site as soon as something is to be changed.
      ...(method === "GET" ? {} : { Origin: origin }),
      ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
    },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  // What Next.js adds to a request.
  request.nextUrl = new URL(request.url);
  return request;
}

/** What the client reports when the database refuses or cannot be reached. */
function failure(code) {
  return code === "offline"
    ? { data: null, error: { code: "", message: "fetch failed" }, status: 0 }
    : { data: null, error: { code, message: code }, status: 400 };
}

/** Reads or("status.neq.completed,status.is.null"); nested rules match all. */
function eitherOf(condition) {
  const rules = condition
    .split(",")
    .map((rule) => rule.match(/^(\w+)\.(eq|neq|gte|is)\.([^()]*)$/));
  if (!rules.every(Boolean)) return () => true;
  return (row) =>
    rules.some(([, key, compare, value]) => {
      const stored = row[key] ?? null;
      if (compare === "is") return stored === null;
      if (stored === null) return false;
      if (compare === "gte") return String(stored) >= value;
      return (String(stored) === value) === (compare === "eq");
    });
}

/** What the database says about a yacht: nothing to whoever is not on it. */
function openYacht(tables, { p_user_id: userId, p_yacht_id: yachtId }) {
  const yacht = tables.yachts?.find(({ id }) => id === yachtId);
  const profile = tables.crew_profiles?.find((row) => row.user_id === userId);
  const membership =
    profile &&
    tables.yacht_crew_memberships?.find(
      (row) =>
        row.yacht_id === yachtId &&
        row.crew_profile_id === profile.id &&
        row.status === "active",
    );
  if (!yacht || (yacht.owner_id !== userId && !membership)) return null;
  return structuredClone({
    yacht,
    place: yacht.owner_id === userId ? "captain" : "crew",
    profileId: profile?.id ?? null,
    membership: membership
      ? { position: "", department: "", since: "", ...membership }
      : null,
  });
}

/**
 * A small stand-in for the Supabase client. Filters work on plain rows and
 * every write is recorded, so tests can check what a route really changed.
 * `files` are the stored files as "bucket/path"; without it every file exists.
 * `fail` names the tables and buckets that answer with an error code, or with
 * "offline"; "yachts update" fails only for changes. `defaults` say what a
 * table adds to a new row by itself, `onUpdate` what it does to a changed one,
 * and `unique` the column that never holds a value twice. `account` is what
 * the database says when somebody's account is opened.
 */
export function fakeDatabase(
  tables,
  {
    onRpc,
    account,
    fail = {},
    files,
    defaults = {},
    onUpdate = {},
    unique = {},
  } = {},
) {
  const writes = [];
  const rpcs = [];
  const removedFiles = [];
  const uploads = [];

  function query(table) {
    const filters = [];
    let change = null;
    let single = null;
    let limit = Infinity;
    let skip = 0;

    const run = () => {
      const refused = fail[table] || fail[`${table} ${change?.kind}`];
      if (refused) return failure(refused);
      const rows = (tables[table] || []).filter((row) =>
        filters.every((matches) => matches(row)),
      );
      const wanted = change?.values?.[unique[table]];
      // A change that meets no row takes nothing away from the others.
      const others = (tables[table] || []).filter((row) =>
        change?.kind === "insert" ? true : rows.length && !rows.includes(row),
      );
      if (wanted && others.some((row) => row[unique[table]] === wanted)) {
        return failure("23505");
      }
      if (change?.kind === "insert") {
        const stored = (tables[table] ||= []);
        const added = [change.values]
          .flat()
          .filter(
            (row) =>
              !change.unique ||
              !stored.some((other) =>
                change.unique.every((key) => other[key] === row[key]),
              ),
          )
          .map((row) => ({ ...defaults[table]?.(row), ...row }));
        stored.push(...added);
        writes.push({ table, kind: "insert", rows: added });
        return finish(added);
      }
      if (change?.kind === "update") {
        for (const row of rows) {
          Object.assign(row, change.values);
          onUpdate[table]?.(row);
        }
        writes.push({ table, kind: "update", values: change.values, rows });
      }
      if (change?.kind === "delete") {
        tables[table] = (tables[table] || []).filter(
          (row) => !rows.includes(row),
        );
        writes.push({ table, kind: "delete", rows });
      }
      return finish(rows.slice(skip, skip + limit));
    };
    const finish = (stored) => {
      // What has been read once does not change by itself.
      const rows = structuredClone(stored);
      if (!single) {
        return { data: rows, error: null, count: rows.length, status: 200 };
      }
      if (rows.length === 1) return { data: rows[0], error: null, status: 200 };
      return single === "maybe" && rows.length === 0
        ? { data: null, error: null, status: 200 }
        : failure("PGRST116");
    };

    const builder = {
      select: () => builder,
      order: () => builder,
      abortSignal: () => builder,
      retry: () => builder,
      or: (condition) => (filters.push(eitherOf(condition)), builder),
      limit: (count) => ((limit = count), builder),
      range: (from, to) => ((limit = to - from + 1), (skip = from), builder),
      eq: (key, value) => (filters.push((row) => row[key] === value), builder),
      neq: (key, value) => (filters.push((row) => row[key] !== value), builder),
      gt: (key, value) => (filters.push((row) => row[key] > value), builder),
      gte: (key, value) => (filters.push((row) => row[key] >= value), builder),
      lt: (key, value) => (filters.push((row) => row[key] < value), builder),
      lte: (key, value) => (filters.push((row) => row[key] <= value), builder),
      is: (key, value) => (
        filters.push((row) => (row[key] ?? null) === value),
        builder
      ),
      not: (key, _is, value) => (
        filters.push((row) => (row[key] ?? null) !== value),
        builder
      ),
      in: (key, values) => (
        filters.push((row) => values.includes(row[key])),
        builder
      ),
      insert: (values) => ((change = { kind: "insert", values }), builder),
      upsert: (values, { onConflict }) => (
        (change = { kind: "insert", values, unique: onConflict.split(",") }),
        builder
      ),
      update: (values) => ((change = { kind: "update", values }), builder),
      delete: () => ((change = { kind: "delete" }), builder),
      single: () => ((single = "exactly"), builder),
      maybeSingle: () => ((single = "maybe"), builder),
      then: (resolve, reject) =>
        Promise.resolve().then(run).then(resolve, reject),
    };
    return builder;
  }

  return {
    writes,
    rpcs,
    removedFiles,
    uploads,
    from: query,
    async rpc(name, args) {
      if (name === "bluedeck_open_account" && account) {
        const refused = fail[name];
        return refused
          ? failure(refused)
          : { data: { complete: true, ...account }, error: null };
      }
      if (name === "bluedeck_open_yacht") {
        const refused = fail[name] || fail.yachts;
        return refused
          ? failure(refused)
          : { data: openYacht(tables, args), error: null };
      }
      rpcs.push({ name, args });
      return onRpc ? onRpc(name, args) : { data: null, error: null };
    },
    storage: {
      from: (bucket) => ({
        createSignedUrls: async (paths) => ({
          data: paths.map((path) => ({
            path,
            signedUrl: `https://signed.example/${bucket}/${path}`,
          })),
          error: null,
        }),
        createSignedUrl: async (path) =>
          files && !files.includes(`${bucket}/${path}`)
            ? { data: null, error: { message: "Object not found" } }
            : {
                data: { signedUrl: `https://signed.example/${bucket}/${path}` },
                error: null,
              },
        upload: async (path, bytes, options) => {
          if (fail[bucket]) return failure(fail[bucket]);
          uploads.push({ file: `${bucket}/${path}`, bytes, options });
          return { data: { path }, error: null };
        },
        remove: async (paths) => {
          removedFiles.push(...paths.map((path) => `${bucket}/${path}`));
          return { data: paths, error: null };
        },
      }),
    },
  };
}
