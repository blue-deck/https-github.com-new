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

test("a captain is told whether an invitation also goes out by e-mail", async () => {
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
    [crew]: { data: { ok: false, reason: "not_changed" }, error: null },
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
    409,
    "not_changed",
  ]);
});

test("one paused yacht pauses the invitations of its captain everywhere", async () => {
  const { loadInvitationAccess } = loadModule("app/lib/yachtCrewServer.ts");
  const access = (rows) =>
    loadInvitationAccess(fakeDatabase({ employer_access: rows }), captain);
  const row = (user_id, status) => ({
    user_id,
    yacht_id: otherYachtId,
    status,
  });
  assert.equal(await access([]), "open");
  assert.equal(
    await access([row(captain, "verified"), row(stranger, "suspended")]),
    "open",
  );
  assert.equal(
    await access([row(captain, "verified"), row(captain, "suspended")]),
    "paused",
  );
  assert.equal(await access([row(captain, "rejected")]), "paused");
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

test("a certificate only takes a file from the crew member's own folder", async (t) => {
  quiet(t);
  const oldFile = `${profileId}/document-1-old.pdf`;
  const newFile = `${profileId}/document-2-new.pdf`;
  const save = async (userId, payload, id = recordId) => {
    const database = fakeDatabase({
      crew_profiles: [{ id: profileId, user_id: crew }],
      crew_documents: [
        {
          id: recordId,
          crew_profile_id: profileId,
          document_type: "Passport",
          file_url: oldFile,
        },
      ],
    });
    const response = await route(
      "app/api/crew-profile/related/route.ts",
      database,
      {
        "app/lib/marketplaceEntitlementsServer.ts": {
          loadMarketplaceEntitlement: async () => ({
            ok: true,
            entitlement: { canUseCrewWorkspace: true },
          }),
        },
        "app/lib/turnstileServer.ts": { getClientIp: () => "127.0.0.1" },
      },
    ).POST(
      memberRequest("POST", {
        userId,
        body: {
          action: "save",
          kind: "document",
          profileId,
          ...(id ? { id } : {}),
          payload,
        },
      }),
    );
    return { status: response.status, body: await response.json(), database };
  };

  assert.equal((await save(stranger, { document_type: "Visa" })).status, 403);
  for (const path of [
    `${otherYachtId}/a.pdf`,
    `${profileId}/../a.pdf`,
    "https://elsewhere.example/a.pdf",
  ]) {
    const refused = await save(crew, { file_url: path });
    assert.equal(refused.status, 400, path);
    assert.deepEqual(refused.database.writes, []);
  }

  const replaced = await save(crew, { file_url: newFile });
  assert.equal(replaced.body.data.has_file, true);
  assert.equal(
    replaced.body.data.file_url,
    `https://signed.example/crew-documents/${newFile}`,
  );
  assert.deepEqual(replaced.database.removedFiles, [
    `crew-documents/${oldFile}`,
  ]);

  const renamed = await save(crew, { document_type: "Schengen Visa" });
  assert.deepEqual(renamed.database.removedFiles, [], "the file stays");
  assert.equal(renamed.body.data.has_file, true);

  // The first answer got lost: the same file does not become a second record.
  const again = await save(
    crew,
    { document_type: "Passport", file_url: oldFile },
    "",
  );
  assert.equal(again.body.data.id, recordId);
  assert.deepEqual(
    again.database.writes.map((write) => write.kind),
    ["update"],
  );
  assert.deepEqual(again.database.removedFiles, []);
  const added = await save(
    crew,
    { document_type: "Visa", file_url: newFile },
    "",
  );
  assert.equal(added.status, 200);
  assert.deepEqual(
    added.database.writes.map((write) => write.kind),
    ["insert"],
  );

  const withoutFile = await save(crew, { file_url: null });
  assert.equal(withoutFile.body.data.has_file, false);
  assert.equal(withoutFile.body.data.file_url, "");
  assert.deepEqual(withoutFile.database.removedFiles, [
    `crew-documents/${oldFile}`,
  ]);
});

test("a profile entry with refused words says so", async (t) => {
  quiet(t);
  for (const [code, status, text] of [
    ["BD010", 400, /Some words are not allowed/],
    ["23514", 409, /safe record or field limit/],
  ]) {
    const response = await route(
      "app/api/crew-profile/related/route.ts",
      fakeDatabase(
        { crew_profiles: [{ id: profileId, user_id: crew }] },
        { fail: { crew_experiences: code } },
      ),
      {
        "app/lib/marketplaceEntitlementsServer.ts": {
          loadMarketplaceEntitlement: async () => ({
            ok: true,
            entitlement: { canUseCrewWorkspace: true },
          }),
        },
        "app/lib/turnstileServer.ts": { getClientIp: () => "127.0.0.1" },
      },
    ).POST(
      memberRequest("POST", {
        userId: crew,
        body: {
          action: "save",
          kind: "experience",
          profileId,
          payload: { yacht_name: "M/Y Aurora" },
        },
      }),
    );
    const answer = await response.json();
    assert.equal(response.status, status, JSON.stringify(answer));
    assert.match(answer.error, text);
  }
});

test("the photo of an experience goes only when nothing shows it any more", async () => {
  const oldPhoto = `${profileId}/old.jpg`;
  const newPhoto = `${profileId}/new.jpg`;
  const save = async (payload, profile = {}) => {
    const database = fakeDatabase({
      crew_profiles: [{ id: profileId, user_id: crew, ...profile }],
      crew_experiences: [
        {
          id: recordId,
          crew_profile_id: profileId,
          yacht_name: "M/Y Test",
          photo_url: oldPhoto,
        },
      ],
      crew_portfolio_photos: [],
    });
    const response = await route(
      "app/api/crew-profile/related/route.ts",
      database,
      {
        "app/lib/marketplaceEntitlementsServer.ts": {
          loadMarketplaceEntitlement: async () => ({
            ok: true,
            entitlement: { canUseCrewWorkspace: true },
          }),
        },
        "app/lib/turnstileServer.ts": { getClientIp: () => "127.0.0.1" },
      },
    ).POST(
      memberRequest("POST", {
        userId: crew,
        body: {
          action: "save",
          kind: "experience",
          profileId,
          id: recordId,
          payload,
        },
      }),
    );
    assert.equal(response.status, 200);
    return { body: await response.json(), database };
  };

  const replaced = await save({ photo_url: newPhoto });
  assert.deepEqual(replaced.database.removedFiles, [
    `crew-portfolio/${oldPhoto}`,
  ]);

  const alsoProfilePhoto = await save(
    { photo_url: newPhoto },
    { profile_photo_url: oldPhoto },
  );
  assert.deepEqual(alsoProfilePhoto.database.removedFiles, []);

  // The form leaves an unchanged photo out.
  const renamed = await save({ yacht_name: "M/Y Other" });
  assert.deepEqual(renamed.database.removedFiles, []);
  assert.equal(
    renamed.body.data.photo_url,
    `https://signed.example/crew-portfolio/${oldPhoto}`,
  );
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
