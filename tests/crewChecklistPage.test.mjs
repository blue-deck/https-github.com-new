import assert from "node:assert/strict";
import test from "node:test";
import { settle } from "./helpers/device.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const yachtId = "20000000-0000-4000-8000-000000000001";
const listId = "60000000-0000-4000-8000-000000000001";
const address = `/api/crew/checklists/${listId}`;
const task = (number, change = {}) => ({
  id: `7000000${number}-0000-4000-8000-000000000000`,
  text: `Task ${number}`,
  completed: false,
  completedAt: null,
  completedByName: null,
  beforePhoto: "",
  afterPhoto: "",
  beforePhotoPath: "",
  afterPhotoPath: "",
  ...change,
});
const checklist = (tasks, change = {}) => ({
  id: listId,
  yachtId,
  yachtName: "M/Y Aurora",
  title: "Morning round",
  assigneeName: "Elif Kaya",
  senderName: "Kaan Demir",
  completed: false,
  createdAt: "2026-12-28T08:00:00Z",
  completedAt: null,
  dueDate: null,
  frequency: "one-time",
  repeating: false,
  captainNote: "",
  returnedNote: "",
  returnedAt: null,
  tasks,
  ...change,
});

/** The page of a list in use: what it stores, sends, says and loads again. */
function open(list, { refused, uploadError = null } = {}) {
  const { react, show } = stage();
  const events = [];
  const supabase = {
    auth: {},
    storage: {
      from: (bucket) => ({
        upload: async (path) => {
          events.push(["store", `${bucket}/${path}`]);
          return { error: uploadError && { message: uploadError } };
        },
        remove: async (paths) => events.push(["remove", ...paths]),
      }),
    },
  };
  const { MemberApiError } = loadModule("app/lib/memberApi.ts", {
    "app/lib/supabase.ts": { supabase },
  });
  let data = { checklist: list };
  const { CrewChecklistPage } = loadModule(
    "app/[lang]/crew/tasks/[checklistId]/CrewChecklistPage.tsx",
    {
      react,
      "next/link": { __esModule: true, default: "a" },
      "next/navigation": {
        useParams: () => ({ checklistId: listId }),
        useRouter: () => ({
          replace: (path) => events.push(["go", path]),
        }),
        usePathname: () => "/",
      },
      "app/lib/supabase.ts": { supabase },
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language: "tr" }),
      },
      "app/lib/feedback.ts": {
        notify: { success: (text) => events.push(["say", text]) },
      },
      "app/lib/memberApi.ts": {
        MemberApiError,
        wasRefused: (error) => error.status > 0,
        memberApi: async (path, { method, body }) => {
          events.push([method, path, body]);
          if (refused)
            throw new MemberApiError("No.", refused.status, refused.code);
          return {
            completedAt: body.completed ? "2026-12-28T09:00:00Z" : null,
          };
        },
        refreshMemberData: (path) => events.push(["renew", path]),
        useMemberData: () => ({
          data,
          error: null,
          reload: () => events.push(["reload"]),
          change: (update) => (data = update(data)),
        }),
      },
    },
  );
  const page = show(() => CrewChecklistPage({}));
  const part = (name) =>
    partsOf(page.now).filter((one) => one.type.name === name);
  return {
    events,
    tasks: () => part("CrewTask").map(({ props }) => props),
    /** The button that hands the list back. */
    finish: () =>
      part("Button").find(({ props }) => props.tone === "primary").props,
    problem: () => part("FormError")[0].props.message,
    again: page.again,
    leave: page.leave,
  };
}
const photo = new File(["x"], "Kanıt.webp", { type: "image/webp" });

test("a tick goes through the site, and the page shows its time", async () => {
  const page = open(checklist([task(1), task(2, { completed: true })]));
  assert.match(page.finish().children, /1 görev kaldı/);
  await page.tasks()[0].onToggle();
  assert.deepEqual(page.events, [
    ["PATCH", `${address}/tasks/${task(1).id}`, { completed: true }],
    ["renew", "/api/crew/workspace"],
  ]);
  page.again();
  const [first] = page.tasks();
  assert.equal(first.task.completed, true);
  assert.equal(first.task.completedAt, "2026-12-28T09:00:00Z");
  assert.equal(first.task.completedByName, "Elif Kaya");
  assert.equal(page.finish().disabled, false);

  // And it can be taken back.
  await first.onToggle();
  page.again();
  assert.deepEqual(page.events[2][2], { completed: false });
  assert.equal(page.tasks()[0].task.completedAt, null);
  assert.equal(page.tasks()[0].task.completedByName, null);
});

test("a photo is stored with its task first, then the task shows it", async () => {
  const page = open(checklist([task(1)]));
  await page.tasks()[0].onProof(photo);
  const [stored, sent, ...rest] = page.events;
  const [, bucket, yacht, taskId, name] = stored.join("/").split("/");
  assert.deepEqual(
    [bucket, yacht, taskId],
    ["task-photos", yachtId, task(1).id],
  );
  assert.match(name, /^after-\d+-kanit\.webp$/);
  assert.deepEqual(sent, [
    "PATCH",
    `${address}/tasks/${task(1).id}`,
    { photoPath: `${yacht}/${taskId}/${name}` },
  ]);
  assert.deepEqual(rest, []);
  page.again();
  assert.equal(page.tasks()[0].task.afterPhotoPath, sent[2].photoPath);
  assert.match(page.tasks()[0].task.afterPhoto, /^blob:/);
  page.leave();
  assert.equal(page.events.length, 2, "a photo that is shown stays");
});

test("a refused photo does not stay behind, one without an answer does", async () => {
  for (const [status, removed] of [
    [409, true],
    [0, false],
  ]) {
    const page = open(checklist([task(1)]), { refused: { status, code: "" } });
    await assert.rejects(page.tasks()[0].onProof(photo));
    page.leave();
    await settle();
    assert.equal(
      page.events.some(([kind]) => kind === "remove"),
      removed,
      String(status),
    );
  }
  const failed = open(checklist([task(1)]), { uploadError: "offline" });
  await assert.rejects(failed.tasks()[0].onProof(photo));
  assert.deepEqual(
    failed.events.map(([kind]) => kind),
    ["store"],
    "without a photo nothing is sent",
  );
});

test("a finished list goes back, and the page closes", async () => {
  const page = open(checklist([task(1, { completed: true })]));
  page.finish().onClick();
  await settle();
  assert.deepEqual(page.events, [
    ["PATCH", address, { action: "complete" }],
    ["say", "Liste tamamlandı. Kaptanınız artık görebilir."],
    ["go", "/crew/tasks"],
    ["renew", "/api/crew"],
  ]);
});

test("when a list has changed in the meantime, the page shows how it is now", async () => {
  for (const [status, reloads] of [
    [404, 1],
    [409, 1],
    [500, 0],
    [0, 0],
  ]) {
    const page = open(checklist([task(1, { completed: true })]), {
      refused: { status, code: "" },
    });
    await assert.rejects(page.tasks()[0].onToggle());
    const loads = () =>
      page.events.filter(([kind]) => kind === "reload").length;
    assert.equal(loads(), reloads, String(status));
    page.finish().onClick();
    await settle();
    assert.equal(loads(), reloads * 2);
    assert.match(page.problem(), /Liste tamamlanamadı/);
    assert.equal(page.finish().pending, false, "it can be tried again");
  }
});
