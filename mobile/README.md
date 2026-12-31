# The apps for iPhone, iPad and Android

Both apps are windows for the site. What changes on the site changes in the
apps at the same moment, without a new version in a store. What the owner of
BlueDeck has to know and do stands in Turkish in `docs/uygulama.md`.

|                        | iPhone and iPad (`ios/`)                                            | Android (`android/`)                                   |
| ---------------------- | ------------------------------------------------------------------- | ------------------------------------------------------ |
| Made of                | a small Swift app around `WKWebView`                                | Google's Trusted Web Activity: Chrome without its bars |
| Login, pages for later | kept by the web view; app-bound domains keep iOS from clearing them | kept by Chrome                                         |
| Notifications          | through Apple (`app/lib/applePushServer.ts`), opened by `News/`     | web push as on the site, shown in the name of the app  |
| Photos                 | the menu of iOS: camera, photos, files                              | a choice on the page: camera or gallery                |
| PDFs and documents     | open in the viewer of iOS, to keep, print or send                   | go to the downloads                                    |
| Links                  | universal links                                                     | app links                                              |

## Why not one framework for both

Capacitor would put a second program around the site on both systems. Its
documentation does not want a live site inside a published app, and packing the
site into the app does not work here: pages, photos and the security check of
the login need the server. On Android it would also take a Firebase account and
a part of our own for everything Chrome already does. Apple has no counterpart
to Trusted Web Activities, so the iPhone gets the smallest app that does it.

## What the site and the apps agree on

- `app/lib/appShell.ts` and `ios/BlueDeck/Questions.swift`: what a page asks
  the app for iPhone. An app stays on phones for a long time, so a page never
  counts on something new without an answer for older apps.
- `app/lib/storeApps.ts`, the Android manifest and the entitlements: which
  links open in the apps.
- `tests/mobileApps.test.mjs` compares them with every `npm test`.

## Trying them

`.github/workflows/apps.yml` builds both apps for every pull request that
touches this folder and uses them like somebody on board: first start, login,
notification, PDF, photo, no connection, invitation. The pictures of every step
are kept with the run for two weeks; those called `store-…` have the sizes and
languages the stores ask for. Behind the apps stands `trial/site.mjs`: the real
pages with a made-up captain and no database.

On a computer with Xcode or the Android tools, on a copy of the project:

```bash
npm ci && CI=1 node mobile/trial/build.mjs
node mobile/trial/site.mjs
```

Then run the scheme `BlueDeck` in Xcode with the environment variable
`BLUEDECK_SITE=http://localhost:3000`, or
`node mobile/trial/android.mjs pictures` with an emulator that is running and
the app installed. Without the variable the app opens the real site.

## Icons

`node mobile/art/draw.mjs` draws every icon and start picture from
`art/mark.svg`.

## Publishing

- **iPhone and iPad**: write the team into `app/lib/storeApps.ts` and
  `DEVELOPMENT_TEAM`, raise `CURRENT_PROJECT_VERSION`, archive with Xcode 26 or
  newer. Notifications need `APPLE_PUSH_KEY_ID` and `APPLE_PUSH_KEY` in the
  settings of the hosting.
- **Android**: `BLUEDECK_KEY_FILE` and `BLUEDECK_KEY_PASSWORD` name the upload
  key, `./gradlew :app:bundleRelease` makes the bundle. Google signs it anew:
  its fingerprint from the Play Console belongs into `app/lib/storeApps.ts`,
  otherwise the app shows the address of the page on top.
- Every version in a store needs a higher `versionCode` and
  `CURRENT_PROJECT_VERSION`. The version people see is the same in both.
