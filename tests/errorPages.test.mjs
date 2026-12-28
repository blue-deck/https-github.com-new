import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buttons, drawing, links, readable } from "./helpers/drawing.mjs";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

/** Draws one of the pages for what is not there. */
function missing(path, { language = "en", user = "" } = {}) {
  return drawing({
    language,
    mocks: { "app/lib/signedInUser.ts": { useSignedInUser: () => user } },
  }).draw(path, "default");
}

test("a page that is not there says so and shows the way on", () => {
  const visitor = missing("app/[lang]/not-found.tsx");
  assert.match(readable(visitor), /This page was not found/);
  assert.deepEqual(links(visitor), [["Go to the home page", "/"]]);
  const member = missing("app/[lang]/not-found.tsx", { language: "tr", user: "1" });
  assert.match(readable(member), /Bu sayfa bulunamadı/);
  assert.deepEqual(links(member), [["Panele git", "/dashboard"]]);

  // Links to job posts are passed on; the post may be closed by then.
  const job = missing("app/[lang]/jobs/[id]/not-found.tsx", { language: "tr" });
  assert.match(readable(job), /Bu ilan artık yayında değil/);
  assert.deepEqual(links(job), [["Tüm ilanları gör", "/jobs"]]);
  const profile = missing("app/[lang]/find-crew/[crewId]/not-found.tsx", {
    user: "1",
  });
  assert.match(readable(profile), /This profile is not visible/);
  assert.deepEqual(links(profile), [["Find crew", "/find-crew"]]);
});

/** The page for a fault, with what its buttons do. */
function broken(error, language = "en") {
  const { react, show } = stage();
  const done = [];
  const noted = [];
  const { default: ErrorPage } = loadModule("app/[lang]/error.tsx", {
    react,
    "next/link": {
      __esModule: true,
      default: ({ children, href }) =>
        React.createElement("a", { href }, children),
    },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language }),
    },
    "app/lib/browserErrors.ts": {
      noteBrowserError: (fault) => noted.push(fault),
    },
  });
  const page = show(() =>
    ErrorPage({ error, retry: () => done.push("retry") }),
  );
  return {
    noted,
    /** What "Try again" does. */
    again() {
      globalThis.window = {
        location: { reload: () => done.push("reload") },
      };
      const [again] =
        page.now.props.children.props.children.props.action.props.children;
      again.props.onClick();
      delete globalThis.window;
      return done;
    },
    html: () => renderToStaticMarkup(page.now),
  };
}

test("a page that broke is written down and can be tried again", () => {
  const error = new Error("Private detail");
  const page = broken(error, "tr");
  assert.deepEqual(page.noted, [error]);
  const html = page.html();
  assert.match(html, /role="alert"/);
  assert.match(readable(html), /Bu sayfa açılamadı/);
  assert.doesNotMatch(html, /Private detail/);
  assert.deepEqual(buttons(html), ["Yeniden dene"]);
  assert.deepEqual(links(html), [["Destek", "/support"]]);
  assert.deepEqual(page.again(), ["retry"]);
  assert.match(readable(broken(error).html()), /could not be opened/);
});

test("a part of the program that did not arrive needs a new page", () => {
  const error = Object.assign(new Error("Failed to load chunk"), {
    name: "ChunkLoadError",
  });
  assert.deepEqual(broken(error).again(), ["reload"]);
});

test("even without the frame of the site there is a page", () => {
  const { react, show } = stage();
  const noted = [];
  const { default: GlobalError } = loadModule("app/global-error.tsx", {
    react,
    "app/lib/browserErrors.ts": {
      noteBrowserError: (fault) => noted.push(fault),
    },
  });
  const error = new Error("Private detail");
  const html = renderToStaticMarkup(show(() => GlobalError({ error })).now);
  assert.deepEqual(noted, [error]);
  // Nobody knows which language was chosen: it says both.
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<h1[^>]*>BlueDeck could not be opened/);
  assert.match(html, /<p lang="tr"[^>]*>BlueDeck açılamadı/);
  assert.doesNotMatch(html, /Private detail/);
  assert.deepEqual(buttons(html), ["Try again · Yeniden dene"]);
  assert.deepEqual(links(html), [["Home · Ana sayfa", "/"]]);
});
