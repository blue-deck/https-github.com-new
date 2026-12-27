import assert from "node:assert/strict";
import test from "node:test";
import {
  certificateCatalog,
  certificateCategory,
  cvCertificates,
  maximumCvCertificates,
  sortCertificates,
} from "../app/lib/crewCertificates.ts";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";

const profileId = "40000000-0000-4000-8000-000000000001";
const supabaseUrl = "https://example.supabase.co";

test("every certificate name appears once and knows its group", () => {
  const names = certificateCatalog.flatMap((group) => group.items);
  assert.equal(new Set(names).size, names.length);
  assert.equal(certificateCategory(" ENG1 Medical "), "Medical");
  assert.equal(certificateCategory("My own course"), "");
  assert.equal(certificateCategory("  "), "");
});

test("the CV shows the identity papers first and then what expires first", () => {
  const paper = (document_type, expiry_date = "", no_expiry = false) => ({
    document_type,
    expiry_date,
    no_expiry,
  });
  const list = [
    paper("WSET Level 1"),
    paper("ENG1 Medical", "2027-02-10"),
    paper("STCW Basic Safety Training", "2026-12-30"),
    paper("Passport", "2032-01-01"),
  ];
  const before = JSON.stringify(list);
  assert.equal(sortCertificates(list)[0].document_type, "Passport");
  const rest = sortCertificates(list)
    .slice(1)
    .map((entry) => entry.document_type);
  assert.ok(
    rest.indexOf("STCW Basic Safety Training") < rest.indexOf("ENG1 Medical"),
    "what expires first comes first",
  );
  assert.equal(JSON.stringify(list), before, "the list itself is not changed");

  const many = Array.from({ length: maximumCvCertificates + 5 }, (_, index) =>
    paper(`Course ${index}`),
  );
  assert.equal(cvCertificates(many).length, maximumCvCertificates);
});

test("a stored file is linked only for the crew member it belongs to", async () => {
  const { crewDocumentPath, signCrewDocuments } = loadModule(
    "app/lib/crewDocumentStorage.ts",
  );
  const own = `${profileId}/document-1-eng1.pdf`;
  const foreign = "50000000-0000-4000-8000-000000000001/document-1-eng1.pdf";
  assert.equal(crewDocumentPath("", profileId, supabaseUrl), "");
  assert.equal(crewDocumentPath(null, profileId, supabaseUrl), "");
  assert.equal(crewDocumentPath(own, profileId, supabaseUrl), own);
  assert.equal(crewDocumentPath(foreign, profileId, supabaseUrl), null);

  const rows = await signCrewDocuments(
    fakeDatabase({}),
    [
      { id: "own", file_url: own },
      { id: "foreign", file_url: foreign },
      { id: "none", file_url: null },
    ],
    profileId,
    supabaseUrl,
  );
  assert.deepEqual(
    rows.map((row) => [row.id, row.file_url, row.has_file]),
    [
      ["own", `https://signed.example/crew-documents/${own}`, true],
      ["foreign", "", false],
      ["none", "", false],
    ],
  );
});

test("a document is stored only when its kind and size are allowed", async () => {
  const { prepareDocumentFile } = loadModule("app/lib/documentUpload.ts", {
    "app/lib/photoUpload.ts": { preparePhotoUpload: async (file) => file },
    "app/lib/supabase.ts": { supabase: {} },
  });
  const file = (name, type, bytes = 10) =>
    new File([new Uint8Array(bytes)], name, { type });
  const pdf = file("ENG1 Şahin.pdf", "application/pdf");
  const word = file(
    "letter.docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.equal(await prepareDocumentFile("crew", pdf), pdf);
  assert.equal(await prepareDocumentFile("crew", word), null);
  assert.equal(await prepareDocumentFile("yacht", word), word);
  assert.equal(
    await prepareDocumentFile(
      "yacht",
      file("setup.exe", "application/x-msdownload"),
    ),
    null,
  );
  assert.equal(
    await prepareDocumentFile(
      "crew",
      file("big.pdf", "application/pdf", 21 * 1024 * 1024),
    ),
    null,
  );
});
