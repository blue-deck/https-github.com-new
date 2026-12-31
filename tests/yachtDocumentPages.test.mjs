import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const certificate = {
  id: "D1",
  title: "Class certificate",
  category: "License",
  fileName: "class.pdf",
  expiryDate: "2026-12-22",
  shared: true,
  createdAt: "2026-01-01T00:00:00Z",
  url: "https://files.example/class.pdf?token=first",
};

/** Everything a component has drawn, one after the other. */
const drawn = (node) =>
  Array.isArray(node)
    ? node.flatMap(drawn)
    : node?.props
      ? [node, ...drawn(node.props.children)]
      : [];

/** The page with the documents of a yacht, and what it asks of BlueDeck. */
function documents(kept = [certificate]) {
  const { react, show } = stage();
  const requests = [];
  const refreshed = [];
  let data = {
    yacht: { name: "M/Y Aurora" },
    isCaptain: true,
    documents: kept,
  };
  const mocks = {
    react,
    "next/navigation": { useParams: () => ({ id: "Y1" }) },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/feedback.ts": {
      notify: { success() {} },
      confirmAction: async () => true,
    },
    "app/lib/documentUpload.ts": {
      useDocumentFile: () => (file, request) => request(file ? "Y1/new" : ""),
    },
    "app/lib/supabase.ts": { supabase: {} },
    "app/lib/memberApi.ts": {
      memberApi: async (address, request) =>
        requests.push([request.method, address, request.body]),
      memberApiMessage: String,
      refreshMemberData: (address) => refreshed.push(address),
      useMemberData: () => ({
        data,
        error: null,
        reload() {},
        change(update) {
          data = update(data);
        },
      }),
    },
  };
  const { DocumentsPage } = loadModule(
    "app/[lang]/yachts/[id]/documents/DocumentsPage.tsx",
    mocks,
  );
  const page = show(() => DocumentsPage());
  let dialog;
  let ask;
  return {
    requests,
    refreshed,
    list: () => data.documents,
    /** The list was loaded again. */
    renew(change) {
      data = {
        ...data,
        documents: data.documents.map((entry) => ({ ...entry, ...change })),
      };
    },
    open(title) {
      const list = drawn(page.now);
      (title
        ? list.find(({ props }) => props.title === title && props.onClick)
        : list.find(({ props }) => props.actions).props.actions
      ).props.onClick();
      ask = () =>
        drawn(page.now).find(({ type }) => type.name === "DocumentDialog");
      const { type, props } = ask();
      dialog = show(() => type(ask()?.props || props));
      return dialog;
    },
    isOpen: () => Boolean(ask()),
    /** Fills in one of the fields of the window. */
    fill(label, value) {
      const field = drawn(dialog.now).find(
        ({ props }) => props.label === label,
      );
      if (typeof field.props.children !== "function") {
        field.props.onChange(value);
        return;
      }
      field.props.children({}).props.onChange({ target: { value } });
    },
    async press(what) {
      if (what === "Save") dialog.now.props.onSubmit();
      else {
        drawn(dialog.now.props.footer)
          .find(({ props }) => props.children === what)
          .props.onClick();
      }
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test("only what was changed about a document is sent", async () => {
  const page = documents();
  page.open("Class certificate");
  page.fill("Name", " Class 2031 ");
  // In the meantime the captain has renewed it on another device.
  page.renew({ expiryDate: "2031-12-22", shared: false });
  await page.press("Save");
  assert.deepEqual(page.requests, [
    ["PATCH", "/api/yachts/Y1/documents/D1", { title: "Class 2031" }],
  ]);
  // The list shows it at once and keeps what the other device has changed.
  const [{ title, expiryDate, shared }] = page.list();
  assert.deepEqual(
    [title, expiryDate, shared],
    ["Class 2031", "2031-12-22", false],
  );
  assert.deepEqual(page.refreshed, ["/api/yachts/Y1"]);
  assert.equal(page.isOpen(), false);
});

test("every field can be changed on its own", async () => {
  for (const [label, value, change] of [
    ["Category", "Insurance", { category: "Insurance" }],
    ["Valid until", "", { expiryDate: null }],
    ["Valid until", "2030-01-01", { expiryDate: "2030-01-01" }],
    ["Show to the crew", false, { shared: false }],
  ]) {
    const page = documents();
    page.open("Class certificate");
    page.fill(label, value);
    await page.press("Save");
    assert.deepEqual(page.requests[0][2], change);
  }
});

test("a deleted document leaves the list at once", async () => {
  const page = documents();
  page.open("Class certificate");
  await page.press("Delete");
  assert.deepEqual(page.requests, [
    ["DELETE", "/api/yachts/Y1/documents/D1", undefined],
  ]);
  assert.deepEqual(page.list(), []);
});

test("a new document says everything about itself", async () => {
  const page = documents();
  const dialog = page.open();
  const file = new File(["x"], "class_certificate-2027.pdf");
  drawn(dialog.now)
    .find(({ props }) => props.onChoose)
    .props.onChoose(file);
  page.fill("Valid until", "2027-05-01");
  await page.press("Save");
  assert.deepEqual(page.requests, [
    [
      "POST",
      "/api/yachts/Y1/documents",
      {
        title: "Class certificate 2027",
        category: "Yacht Papers",
        expiryDate: "2027-05-01",
        shared: false,
        path: "Y1/new",
        fileName: "class_certificate-2027.pdf",
      },
    ],
  ]);
});
