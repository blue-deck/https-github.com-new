import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const root = new URL("../", import.meta.url).pathname;
const captain = "10000000-0000-4000-8000-000000000001";
const stranger = "10000000-0000-4000-8000-000000000002";
const crew = "10000000-0000-4000-8000-000000000003";
const yachtId = "20000000-0000-4000-8000-000000000001";
const otherYachtId = "20000000-0000-4000-8000-000000000002";
const recordId = "30000000-0000-4000-8000-000000000001";
const profileId = "40000000-0000-4000-8000-000000000001";

const yachts = () => [
  { id: yachtId, owner_id: captain, name: "M/Y Aurora" },
  { id: otherYachtId, owner_id: stranger, name: "S/Y Boreas" },
];
const context = (values) => ({ params: Promise.resolve(values) });
const quiet = (t) => t.mock.method(console, "error", () => {});

function route(path, database, extra = {}) {
  return loadModule(path, {
    ...signedInMocks(database),
    "next/server": {
      ...loadModuleNextServer(),
      after: (work) => (typeof work === "function" ? work() : work),
    },
    ...extra,
  });
}

function loadModuleNextServer() {
  return { NextResponse: Response, NextRequest: Request };
}

test("every address of a yacht answers its own captain only", async () => {
  const paths = globSync("app/api/yachts/[[]id]/**/route.ts", { cwd: root });
  assert.ok(paths.length >= 8, "the yacht addresses were not found");
  let checked = 0;
  for (const path of paths) {
    const source = readFileSync(root + path, "utf8");
    const methods = [
      ...source.matchAll(
        /export async function (GET|POST|PUT|PATCH|DELETE)\b/g,
      ),
    ].map((match) => match[1]);
    assert.ok(methods.length, path);
    for (const method of methods) {
      const ask = async (userId, id = yachtId) => {
        const database = fakeDatabase({ yachts: yachts() });
        const response = await route(path, database)[method](
          memberRequest(method, { userId, body: method === "GET" ? null : {} }),
          context({
            id,
            membershipId: recordId,
            invitationId: recordId,
            documentId: recordId,
            checklistId: recordId,
            workId: recordId,
            photoId: recordId,
            equipmentId: recordId,
            itemId: recordId,
            recordId,
            kind: "log",
          }),
        );
        assert.deepEqual(database.writes, [], `${method} ${path} wrote`);
        assert.deepEqual(
          database.rpcs,
          [],
          `${method} ${path} called a function`,
        );
        return [response.status, (await response.json()).code];
      };
      const name = `${method} ${path}`;
      // Editing answers as if the yacht did not exist; both are a refusal.
      const [status] = await ask(stranger);
      assert.ok(status === 403 || status === 404, `${name} answered ${status}`);
      assert.deepEqual(await ask(""), [401, "login_required"], name);
      assert.deepEqual(
        await ask(captain, "not-a-yacht"),
        [404, "not_found"],
        name,
      );
      checked += 1;
    }
  }
  assert.ok(checked >= 15, `only ${checked} addresses were checked`);
});

test("the crew opens what is shared; the captain keeps the rest", async (t) => {
  quiet(t);
  const open = {};
  for (const path of globSync("app/api/yachts/[[]id]/**/route.ts", {
    cwd: root,
  })) {
    const source = readFileSync(root + path, "utf8");
    for (const [, method] of source.matchAll(
      /export async function (GET|POST|PUT|PATCH|DELETE)\b/g,
    )) {
      const database = fakeDatabase({
        yachts: yachts(),
        crew_profiles: [{ id: profileId, user_id: crew }],
        yacht_crew_memberships: [
          {
            id: recordId,
            yacht_id: yachtId,
            crew_profile_id: profileId,
            status: "active",
          },
        ],
      });
      const response = await route(path, database)[method](
        memberRequest(method, {
          userId: crew,
          body: method === "GET" ? null : {},
        }),
        context({
          id: yachtId,
          membershipId: recordId,
          invitationId: recordId,
          documentId: recordId,
          checklistId: recordId,
          taskId: recordId,
          workId: recordId,
          photoId: recordId,
          equipmentId: recordId,
          itemId: recordId,
          recordId,
          kind: "log",
        }),
      );
      const { code } = await response.json();
      const address = path.slice(
        "app/api/yachts/[id]".length,
        -"/route.ts".length,
      );
      if (code === "captain_only") {
        assert.equal(response.status, 403);
        assert.deepEqual(database.rpcs, [], `${method} ${path}`);
      } else {
        (open[address || "/"] ||= []).push(method);
      }
    }
  }
  for (const methods of Object.values(open)) methods.sort();
  assert.deepEqual(open, {
    "/": ["GET"],
    "/checklists": ["GET"],
    "/crew": ["GET"],
    // Leaving the yacht oneself.
    "/crew/[membershipId]": ["DELETE"],
    "/documents": ["GET"],
    "/expenses": ["GET"],
    "/inventory": ["GET"],
    "/inventory/[itemId]": ["GET", "POST"],
    "/logbook": ["GET"],
    "/maintenance": ["GET"],
    "/maintenance/[equipmentId]": ["GET"],
    "/maintenance/hours": ["PUT"],
    "/photos": ["POST"],
    "/photos/[photoId]": ["DELETE"],
    // What of it is their own is decided by the database.
    "/records/[kind]": ["POST"],
    "/records/[kind]/[recordId]": ["DELETE", "PATCH"],
    "/rest": ["GET", "POST", "PUT"],
    "/work": ["GET", "POST"],
    "/work/[workId]": ["DELETE", "GET", "PATCH"],
    "/work/[workId]/notes": ["POST"],
  });
});

test("a captain is told whether an invitation also goes out by email", async () => {
  const invite = async (mailKey, body) => {
    const database = fakeDatabase(
      { yachts: yachts() },
      {
        onRpc: (name) => ({
          data: {
            bluedeck_issue_crew_invitation: { id: recordId },
            bluedeck_read_delivery_keys: { mailKey },
            bluedeck_take_deliveries: [],
          }[name],
          error: null,
        }),
      },
    );
    const response = await route(
      "app/api/yachts/[id]/crew-invitations/route.ts",
      database,
      {
        "app/lib/deliveriesServer.ts": loadModule(
          "app/lib/deliveriesServer.ts",
          { "next/server": { after: () => {} } },
        ),
      },
    ).POST(
      memberRequest("POST", {
        userId: captain,
        body: { position: "Chef", ...body },
      }),
      context({ id: yachtId }),
    );
    assert.equal(response.status, 201);
    const answer = await response.json();
    assert.doesNotMatch(JSON.stringify(answer), /xkeysib/);
    assert.match(answer.invitation.link, /\/invitations\/[0-9a-f-]{36}$/);
    return answer.sendsEmails;
  };
  // The same for every address: whether it has an account stays unsaid.
  const email = "someone@example.invalid";
  assert.equal(await invite("xkeysib-1", { email }), true);
  assert.equal(await invite(null, { email }), false);
  assert.equal(await invite(null, { crewId: "4C352B4B" }), false);
});

test("a yacht document needs a file from the yacht's own folder", async (t) => {
  quiet(t);
  const ownFile = `${yachtId}/document-1-class.pdf`;
  const foreignFile = `${otherYachtId}/document-1-class.pdf`;
  const add = async (path, change = {}, documents = []) => {
    const database = fakeDatabase(
      { yachts: yachts(), yacht_documents: documents },
      { files: [`documents/${ownFile}`, `documents/${foreignFile}`] },
    );
    const response = await route(
      "app/api/yachts/[id]/documents/route.ts",
      database,
    ).POST(
      memberRequest("POST", {
        userId: captain,
        body: {
          title: "Class certificate",
          category: "License",
          expiryDate: "2027-05-01",
          shared: false,
          path,
          fileName: "class.pdf",
          ...change,
        },
      }),
      context({ id: yachtId }),
    );
    return {
      status: response.status,
      body: await response.json(),
      database,
      added: database.writes
        .filter((write) => write.kind === "insert")
        .flatMap((write) => write.rows),
    };
  };

  for (const path of [
    foreignFile,
    `${yachtId}/../${foreignFile}`,
    `${yachtId}/missing.pdf`,
    "",
  ]) {
    const refused = await add(path);
    assert.equal(refused.body.code, "file_missing", path);
    assert.deepEqual(refused.database.writes, []);
  }
  const privately = await add(ownFile);
  assert.equal(privately.status, 201);
  assert.equal(privately.added[0].visibility, "captain");
  const shared = await add(ownFile, { shared: true });
  assert.equal(shared.added[0].visibility, "crew");
  const unclear = await add(ownFile, { shared: "yes" });
  assert.equal(unclear.added[0].visibility, "captain");
  // A new document has to say everything about itself.
  for (const [change, code] of [
    [{ expiryDate: "2027-02-30" }, "invalid_date"],
    [{ expiryDate: undefined }, "invalid_date"],
    [{ title: undefined }, "invalid_title"],
    [{ category: undefined }, "invalid_category"],
  ]) {
    assert.equal((await add(ownFile, change)).body.code, code);
  }

  // The first answer got lost: the same file does not become a second record.
  const again = await add(ownFile, { title: "Class 2027" }, [
    {
      id: recordId,
      yacht_id: yachtId,
      file_url: ownFile,
      title: "Class certificate",
    },
    {
      id: profileId,
      yacht_id: otherYachtId,
      file_url: ownFile,
      title: "Another yacht",
    },
  ]);
  assert.equal(again.status, 200);
  assert.equal(again.body.documentId, recordId);
  assert.deepEqual(again.added, []);
  assert.deepEqual(
    again.database.writes
      .flatMap((write) => write.rows)
      .map((row) => row.title),
    ["Class 2027"],
  );

  const full = await add(
    ownFile,
    {},
    Array.from({ length: 250 }, (_, index) => ({
      id: `document-${index}`,
      yacht_id: yachtId,
      file_url: `${yachtId}/${index}.pdf`,
    })),
  );
  assert.deepEqual([full.status, full.body.code], [409, "document_limit"]);
  assert.deepEqual(full.added, []);
});

test("a document changes only in what its captain has changed", async (t) => {
  quiet(t);
  const newFile = `${yachtId}/document-2-class.pdf`;
  const change = async (body) => {
    const database = fakeDatabase(
      {
        yachts: yachts(),
        yacht_documents: [
          {
            id: recordId,
            yacht_id: yachtId,
            title: "Class certificate",
            category: "License",
            expiry_date: "2031-12-22",
            visibility: "captain",
            file_url: `${yachtId}/document-1-class.pdf`,
          },
        ],
      },
      { files: [`documents/${newFile}`] },
    );
    const response = await route(
      "app/api/yachts/[id]/documents/[documentId]/route.ts",
      database,
      {
        "app/lib/storageDeletionServer.ts": {
          drainStorageDeletions: async () => {},
        },
      },
    ).PATCH(
      memberRequest("PATCH", { userId: captain, body }),
      context({ id: yachtId, documentId: recordId }),
    );
    const { code = "" } = await response.json();
    return {
      answer: [response.status, code],
      written: database.writes.map((write) => write.values),
    };
  };

  const cases = [
    [{ title: "Class 2031" }, { title: "Class 2031" }],
    [{ expiryDate: null }, { expiry_date: null }],
    [{ expiryDate: "2032-01-01" }, { expiry_date: "2032-01-01" }],
    [{ shared: true }, { visibility: "crew" }],
    [{ shared: false }, { visibility: "captain" }],
    [{ category: "Insurance" }, { category: "Insurance" }],
    [
      { path: newFile, fileName: "class.pdf" },
      { file_url: newFile, file_name: "class.pdf" },
    ],
  ];
  for (const [body, row] of cases) {
    const { answer, written } = await change(body);
    assert.deepEqual(answer, [200, ""]);
    assert.deepEqual(written, [row]);
  }
  assert.deepEqual(await change({}), { answer: [200, ""], written: [] });
  for (const [body, code] of [
    [{ title: " " }, "invalid_title"],
    [{ title: "x".repeat(121) }, "invalid_title"],
    [{ category: "Secrets" }, "invalid_category"],
    [{ expiryDate: "" }, "invalid_date"],
    [{ expiryDate: "2027-02-30" }, "invalid_date"],
    [{ path: `${otherYachtId}/a.pdf` }, "file_missing"],
  ]) {
    assert.deepEqual(await change(body), { answer: [400, code], written: [] });
  }
});

test("administration refuses everybody the database does not know as administrator", async (t) => {
  quiet(t);
  const database = fakeDatabase(
    {},
    {
      onRpc: (_name, args) =>
        args.p_admin_user_id === captain
          ? { data: [], error: null }
          : { data: null, error: { code: "42501" } },
    },
  );
  const { GET } = route("app/api/admin/yachts/route.ts", database);
  const ask = (userId) => {
    const request = memberRequest("GET", { userId, query: "?search=aurora" });
    Object.defineProperty(request, "nextUrl", { value: new URL(request.url) });
    return GET(request);
  };
  assert.equal((await ask(crew)).status, 403);
  assert.equal((await ask("")).status, 401);
  assert.equal((await ask(captain)).status, 200);
  assert.equal(database.rpcs.at(-1).args.p_search, "aurora");
});

test("pausing a captain needs a clear request", async (t) => {
  quiet(t);
  const answers = {
    [captain]: { data: { ok: false, reason: "note_required" }, error: null },
    [stranger]: { data: { ok: true }, error: null },
    [crew]: { data: { ok: false, reason: "not_found" }, error: null },
  };
  const database = fakeDatabase(
    {},
    { onRpc: (_name, args) => answers[args.p_admin_user_id] },
  );
  const { PATCH } = route("app/api/admin/yachts/[id]/route.ts", database);
  const change = async (userId, body, id = yachtId) => {
    const response = await PATCH(
      memberRequest("PATCH", { userId, body }),
      context({ id }),
    );
    return [response.status, (await response.json()).code];
  };
  assert.deepEqual(await change(stranger, { paused: "yes" }), [
    400,
    "invalid_request",
  ]);
  assert.deepEqual(
    await change(stranger, { paused: true, reason: "x".repeat(241) }),
    [400, "invalid_request"],
  );
  assert.deepEqual(database.rpcs, []);
  assert.deepEqual(await change(captain, { paused: true, reason: " " }), [
    400,
    "note_required",
  ]);
  assert.deepEqual(
    await change(stranger, { paused: true, reason: " Fake yacht " }),
    [200, undefined],
  );
  assert.equal(database.rpcs.at(-1).args.p_note, "Fake yacht");
  assert.deepEqual(await change(stranger, { paused: false }, "unknown"), [
    404,
    "not_found",
  ]);
  assert.deepEqual(await change(crew, { paused: true, reason: "Fake" }), [
    404,
    "not_found",
  ]);
});

test("only a clear yes of the database opens the invitations", async () => {
  const { loadInvitationAccess } = loadModule("app/lib/yachtCrewServer.ts");
  const access = async (answer) => {
    const database = fakeDatabase({}, { onRpc: () => answer });
    const said = await loadInvitationAccess(database, captain);
    assert.deepEqual(database.rpcs, [
      { name: "bluedeck_may_invite_crew", args: { p_user_id: captain } },
    ]);
    return said;
  };
  assert.equal(await access({ data: true, error: null }), "open");
  assert.equal(await access({ data: false, error: null }), "paused");
  assert.equal(await access({ data: null, error: null }), "paused");
  await assert.rejects(access({ data: null, error: { code: "XX000" } }));
});

test("a yacht is deleted only with its name and without an open question", async (t) => {
  quiet(t);
  const remove = async (answer) => {
    const database = fakeDatabase(
      { yachts: yachts() },
      {
        onRpc: (name) =>
          name === "bluedeck_delete_yacht" ? answer : { data: [], error: null },
      },
    );
    const response = await route(
      "app/api/yachts/[id]/route.ts",
      database,
    ).DELETE(
      memberRequest("DELETE", {
        userId: captain,
        body: { confirmation: "M/Y Aurora" },
      }),
      context({ id: yachtId }),
    );
    assert.equal(database.rpcs[0].args.p_confirmation, "M/Y Aurora");
    return [response.status, (await response.json()).code];
  };
  const no = (reason) => ({ data: { ok: false, reason }, error: null });
  assert.deepEqual(await remove(no("name_mismatch")), [400, "name_mismatch"]);
  assert.deepEqual(await remove(no("paused")), [409, "yacht_paused"]);
  assert.deepEqual(await remove(no("not_found")), [404, "not_found"]);
  assert.deepEqual(await remove({ data: null, error: { code: "XX000" } }), [
    500,
    undefined,
  ]);
});

test("every refusal of an invitation has its own explanation", async () => {
  const { invitationFailure } = loadModule("app/lib/crewInvitationServer.ts");
  const { invitationProblem } = loadModule(
    "app/components/invitations/invitationTexts.ts",
  );
  const limit = (message) => ({ code: "54000", message });
  const expected = [
    [{ code: "42501", message: "" }, 403, "invitations_paused"],
    [{ code: "BD001", message: "" }, 409, "recently_declined"],
    [{ code: "BD002", message: "" }, 409, "blocked"],
    [{ code: "P0002", message: "" }, 404, "crew_id_not_found"],
    [{ code: "23505", message: "" }, 409, "already_invited"],
    [
      limit("A yacht can have at most 50 pending crew invitations."),
      409,
      "too_many_waiting",
    ],
    [
      limit("A yacht can retain at most 200 crew invitations."),
      409,
      "invitation_storage",
    ],
    [
      limit("An account can issue at most 30 crew invitations in 24 hours."),
      429,
      "invitation_limit",
    ],
    [{ code: "22023", message: "" }, 400, "not_eligible"],
  ];
  for (const [error, status, code] of expected) {
    const response = invitationFailure(error);
    assert.deepEqual(
      [response.status, (await response.json()).code],
      [status, code],
    );
  }
  const texts = expected.flatMap(([, , code]) =>
    ["en", "tr"].map((language) => invitationProblem(code, language)),
  );
  assert.equal(new Set(texts).size, texts.length, "two refusals read the same");
  assert.equal(invitationFailure({ message: "timeout" }).status, 500);
});

test("a captain sees until when the papers on the crew's CVs are valid", async () => {
  const paper = (document_type, expiry_date, values = {}) => ({
    crew_profile_id: profileId,
    document_type,
    expiry_date,
    no_expiry: false,
    show_on_cv: true,
    file_url: `${profileId}/document-1-secret.pdf`,
    ...values,
  });
  const database = fakeDatabase({
    yachts: yachts(),
    yacht_crew_memberships: [
      {
        id: recordId,
        yacht_id: yachtId,
        crew_profile_id: profileId,
        status: "active",
        position: "Deckhand",
        start_date: "2026-12-01",
        crew_profiles: {
          id: profileId,
          full_name: "Ada Deniz",
          public_crew_id: "BDTEST01",
        },
      },
    ],
    crew_documents: [
      paper("Passport", "2032-01-01"),
      paper("ENG1 Medical", "2026-02-10"),
      paper("ENG1 Medical", "2028-02-10"),
      paper("Barista", null, { no_expiry: true }),
      paper("Barista", "2020-01-01"),
      paper("Residence Permit", "2027-01-15", { show_on_cv: false }),
      paper("WSET Level 1", null),
      paper("Passport", "2027-03-01", { crew_profile_id: otherYachtId }),
    ],
    crew_invitations: [],
    employer_access: [],
  });
  const response = await route(
    "app/api/yachts/[id]/crew/route.ts",
    database,
  ).GET(memberRequest("GET", { userId: captain }), context({ id: yachtId }));
  const answer = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(answer.members[0].papers, [
    { name: "ENG1 Medical", expiryDate: "2028-02-10" },
    { name: "Passport", expiryDate: "2032-01-01" },
  ]);
  assert.doesNotMatch(JSON.stringify(answer), /secret|Residence Permit/);
});
