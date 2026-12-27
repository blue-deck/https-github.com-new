import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const requireDependency = createRequire(import.meta.url);
const root = new URL("../../", import.meta.url);

/**
 * Loads an app module in Node the way the bundler would, following its own
 * imports. `mocks` replaces a package or a project path with a given object.
 */
export function loadModule(path, mocks = {}) {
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

/**
 * A small stand-in for the Supabase client. Filters work on plain rows and
 * every write is recorded, so tests can check what a route really changed.
 */
export function fakeDatabase(tables, { onRpc, fail = {} } = {}) {
  const writes = [];
  const rpcs = [];

  function query(table) {
    const filters = [];
    let change = null;
    let single = null;
    let limit = Infinity;
    let skip = 0;

    const run = () => {
      if (fail[table]) return { data: null, error: { code: fail[table] } };
      const rows = (tables[table] || []).filter((row) =>
        filters.every((matches) => matches(row)),
      );
      if (change?.kind === "insert") {
        const added = [change.values].flat().map((row) => ({ ...row }));
        (tables[table] ||= []).push(...added);
        writes.push({ table, kind: "insert", rows: added });
        return finish(added);
      }
      if (change?.kind === "update") {
        for (const row of rows) Object.assign(row, change.values);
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
    const finish = (rows) => {
      if (!single) return { data: rows, error: null, count: rows.length };
      if (rows.length === 1) return { data: rows[0], error: null };
      return single === "maybe" && rows.length === 0
        ? { data: null, error: null }
        : { data: null, error: { code: "PGRST116" } };
    };

    const builder = {
      select: () => builder,
      order: () => builder,
      or: () => builder,
      limit: (count) => ((limit = count), builder),
      range: (from, to) => ((limit = to - from + 1), (skip = from), builder),
      eq: (key, value) => (filters.push((row) => row[key] === value), builder),
      neq: (key, value) => (filters.push((row) => row[key] !== value), builder),
      is: (key, value) => (
        filters.push((row) => (row[key] ?? null) === value), builder
      ),
      in: (key, values) => (
        filters.push((row) => values.includes(row[key])), builder
      ),
      insert: (values) => ((change = { kind: "insert", values }), builder),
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
    from: query,
    async rpc(name, args) {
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
      }),
    },
  };
}
