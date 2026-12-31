// BlueDeck without a connection, and news for the member of this device.
//
// On a member's own device app/lib/deviceCopies.ts keeps the pages that were
// open last. This worker answers with them when the network does not.
const PAGES = "bluedeck-pages";
const FILES = "bluedeck-files";
// Nobody waits longer than this for a page that is already here.
const PATIENCE = 6000;
const PATIENCE_WHEN_SLOW = 1500;

// Keep this revision aligned with app/manifest.ts when the icons change.
const PWA_ASSET_REVISION = "2026-08-01-1";
const ICON_URL = `/app-icon-192.png?v=${PWA_ASSET_REVISION}`;
// Phones draw this one in a single colour at the top of the screen.
const STATUS_ICON_URL = `/app-badge-96.png?v=${PWA_ASSET_REVISION}`;

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    Promise.all([
      forgetOlderWorker(),
      self.registration.navigationPreload
        ? self.registration.navigationPreload.enable().catch(function () {})
        : undefined,
      self.clients.claim()
    ])
  );
});

/** Until 2027 the worker had a store of its own. */
async function forgetOlderWorker() {
  for (const name of await caches.keys()) {
    if (name.startsWith("bluedeck-yachtos")) await caches.delete(name);
  }
}

// What /api/ answers is private and never kept here. That is up to the page
// itself, which knows whose device this is.
self.addEventListener("fetch", function (event) {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(showPage(event, url));
  } else if (
    url.pathname.startsWith("/_next/static/") ||
    (url.pathname.startsWith("/media/") && request.destination === "image")
  ) {
    event.respondWith(showFile(event));
  } else if (url.pathname === "/_next/image") {
    if ((url.searchParams.get("url") || "").startsWith("/")) {
      event.respondWith(showPicture(event));
    }
  } else if (
    request.headers.has("rsc") &&
    !request.headers.has("next-router-prefetch")
  ) {
    event.respondWith(showPart(event, url));
  }
});

let slowUntil = 0;

/** The answer, or nothing when it does not come in time. */
async function inTime(answer, began) {
  const patience = Date.now() < slowUntil ? PATIENCE_WHEN_SLOW : PATIENCE;
  const first = await Promise.race([
    answer,
    new Promise(function (resolve) {
      setTimeout(resolve, patience);
    })
  ]);
  // The next page does not have to find out again, unless this answer still
  // comes soon enough. Then the next one is worth waiting for.
  slowUntil = first ? 0 : Date.now() + 60000;
  if (!first) {
    answer.then(
      function (late) {
        if (late && Date.now() - began < PATIENCE) slowUntil = 0;
      },
      function () {}
    );
  }
  return first;
}

async function showPage(event, url) {
  const kept = await keptPage(url.pathname);
  const network = loadPage(event).catch(function () {});
  // Also when it comes too late, so that the browser does not break it off.
  event.waitUntil(network);
  const answer = await (kept ? inTime(network, Date.now()) : network);
  if (answer && !(kept && answer.status >= 500)) return answer;
  if (kept) return kept;

  const dashboard = await keptPage("/dashboard");
  if (dashboard && url.pathname === "/") {
    return Response.redirect("/dashboard", 302);
  }
  return new Response(offlinePage(Boolean(dashboard)), {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'",
      "Cache-Control": "no-store"
    }
  });
}

async function loadPage(event) {
  return (await event.preloadResponse) || fetch(event.request);
}

/**
 * What Next.js asks for instead of a whole page. Without it Next.js opens the
 * page itself, and that one may be here.
 */
async function showPart(event, url) {
  const began = Date.now();
  const answer = fetch(event.request);
  if (!(await keptPage(url.pathname))) return answer;
  while (!(await inTime(answer, began))) {
    // A page that opens anew breaks off what is still being saved.
    const page = await self.clients.get(event.clientId);
    if (!page || (await ask(page, { type: "saving" }, 500)) === false) {
      return Response.error();
    }
  }
  return answer;
}

/** The name of a file changes with what is in it, so a kept one is right. */
async function showFile(event) {
  return (await keptFile(event.request)) || loadFile(event);
}

/** A picture of BlueDeck keeps its name; a newer one shows the next time. */
async function showPicture(event) {
  const kept = await keptFile(event.request);
  if (!kept) return loadFile(event);
  event.waitUntil(loadFile(event).catch(function () {}));
  return kept;
}

async function loadFile(event) {
  const answer = await fetch(event.request);
  // Only a device that keeps pages needs the files that belong to them.
  if (answer.ok && (await keepsPages())) {
    const copy = answer.clone();
    event.waitUntil(
      caches
        .open(FILES)
        .then(function (files) {
          // The address alone, so that a newer one takes its place.
          return files.put(event.request.url, copy);
        })
        .catch(function () {})
    );
  }
  return answer;
}

function keptPage(pathname) {
  return find(pathname, PAGES);
}

function keptFile(request) {
  return find(request, FILES);
}

// A device that cannot read its own storage still has the network.
async function find(what, store) {
  try {
    return await caches.match(what, { cacheName: store, ignoreVary: true });
  } catch {
    return undefined;
  }
}

async function keepsPages() {
  try {
    return await caches.has(PAGES);
  } catch {
    return false;
  }
}

/** For a page that was never open on this device. */
function offlinePage(hasDashboard) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta name="theme-color" content="#ffffff" />
    <title>BlueDeck</title>
    <style>
      *{box-sizing:border-box}
      body{display:grid;min-height:100vh;min-height:100dvh;margin:0;padding:24px;place-items:center;background:#f5f8fb;color:#10263f;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
      main{width:100%;max-width:420px;padding:36px 24px 24px;border:1px solid #e0e8ef;border-radius:16px;background:#fff;text-align:center}
      svg{width:40px;height:40px;fill:none;stroke:#086b78;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
      h1{margin:16px 0 8px;color:#071f3c;font-size:21px;line-height:1.3}
      p{margin:0 0 24px;color:#5a6e84}
      a,button{display:block;width:100%;min-height:48px;margin-top:10px;padding:12px;border:1px solid #cfdae4;border-radius:12px;background:#fff;color:#071f3c;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
      button{border-color:#052440;background:#052440;color:#fff}
      :focus-visible{outline:3px solid #0a8ea0;outline-offset:2px}
    </style>
  </head>
  <body>
    <main>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h.01M8.5 16.429a5 5 0 0 1 7 0M5 12.859a10 10 0 0 1 5.17-2.69M19 12.859a10 10 0 0 0-2.007-1.523M2 8.82a15 15 0 0 1 4.177-2.643M22 8.82a15 15 0 0 0-11.288-3.764M2 2l20 20" /></svg>
      <h1 data-tr="Bağlantı yok">No connection</h1>
      <p data-tr="Bu sayfa cihazınızda kayıtlı değil. Bağlantı gelince kendiliğinden açılır.">This page is not on your device. It opens by itself once you are connected.</p>
      <button type="button" data-tr="Yeniden dene">Try again</button>
      ${hasDashboard ? '<a href="/dashboard" data-tr="Panele git">Go to the dashboard</a>' : ""}
    </main>
    <script>
      function again() { location.reload(); }
      document.querySelector("button").onclick = again;
      addEventListener("online", again);
      // A weak connection comes and goes without the device noticing it.
      function look() {
        setTimeout(function () {
          if (document.visibilityState !== "visible") return look();
          fetch(location.href, { method: "HEAD", cache: "no-store" }).then(
            function (answer) { answer.status < 500 ? again() : look(); },
            look
          );
        }, 15000);
      }
      look();
      // What somebody has chosen, otherwise what the device speaks.
      var language = navigator.language;
      try {
        language = localStorage.getItem("bluedeck.language") || language;
      } catch {}
      if (/^tr/i.test(language)) {
        document.documentElement.lang = "tr";
        document.querySelectorAll("[data-tr]").forEach(function (part) {
          part.textContent = part.dataset.tr;
        });
      }
    </script>
  </body>
</html>`;
}

// Something new for the member of this device. The text comes ready to read
// from app/lib/deliveriesServer.ts.
self.addEventListener("push", function (event) {
  event.waitUntil(showNews(readNews(event.data)));
});

function readNews(data) {
  try {
    return data.json();
  } catch {
    return {};
  }
}

async function showNews(news) {
  const link = isOwnPage(news.link) ? news.link : "/notifications";
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true
  });
  // Every open page brings itself up to date and says whether somebody is
  // reading this very conversation. The address a window has for a service
  // worker is only the one it began with.
  const answers = await Promise.all(
    windows.map(function (client) {
      const answer = ask(client, { type: "news", link: link }, 1000);
      // A page in the background may be asleep.
      return client.visibilityState === "visible" && answer;
    })
  );
  const alreadySeen = answers.includes(true);

  if ("setAppBadge" in self.navigator && news.unread > 0) {
    self.navigator.setAppBadge(news.unread).catch(function () {});
  }
  const tag = String(news.tag || link);
  // A browser takes the permission away when a message shows nothing.
  await self.registration.showNotification(String(news.title || "BlueDeck"), {
    body: String(news.body || ""),
    icon: ICON_URL,
    badge: STATUS_ICON_URL,
    tag: tag,
    renotify: !alreadySeen,
    silent: alreadySeen,
    data: { link: link }
  });
  if (!alreadySeen) return;
  const shown = await self.registration.getNotifications({ tag: tag });
  shown.forEach(function (notification) {
    notification.close();
  });
}

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const saved = event.notification.data;
  event.waitUntil(
    openPage(saved && isOwnPage(saved.link) ? saved.link : "/notifications")
  );
});

async function openPage(link) {
  const windows = await self.clients.matchAll({ type: "window" });
  const open =
    windows.find(function (client) {
      return client.focused;
    }) ||
    windows.find(function (client) {
      return client.visibilityState === "visible";
    }) ||
    windows[0];
  // The mark tells the page that its notification has been read.
  const marked = `${link}#news`;
  if (!open) return self.clients.openWindow(marked);
  await open.focus();
  // The page goes there by itself, so unsaved work is not lost. One that does
  // not answer, such as a CV in a tab of its own, is loaded anew.
  if (await ask(open, { type: "open", link: link }, 2000)) return;
  await open.navigate(marked);
}

/** What a page answers; nothing when it does not do so in time. */
function ask(client, message, patience) {
  return new Promise(function (resolve) {
    const channel = new MessageChannel();
    channel.port1.onmessage = function (event) {
      resolve(event.data);
    };
    client.postMessage(message, [channel.port2]);
    setTimeout(resolve, patience);
  });
}

function isOwnPage(link) {
  return typeof link === "string" && /^\/(?![/\\])/.test(link);
}
