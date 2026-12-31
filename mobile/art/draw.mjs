// Draws the icons of the apps and the pictures of their first moment from the
// mark in mark.svg and the logo of the site:
//   node mobile/art/draw.mjs
// Run it again when one of them changes, and keep what it writes.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const here = new URL("./", import.meta.url);
const read = (path) => readFileSync(new URL(path, here));
const [, shape] = String(read("mark.svg")).match(/ d="([^"]+)"/);

/** How far the mark reaches within its square of 1024. */
const reach = { left: 127, top: 246, right: 896, bottom: 769 };
const width = reach.right - reach.left;
const middle = [(reach.left + reach.right) / 2, (reach.top + reach.bottom) / 2];
const navy = "#061731";
const header = "#041629";

/** The mark in the middle of a square, as wide as `share` of it. */
function placed(size, share) {
  const scale = (size * share) / width;
  const [x, y] = middle.map((value) => size / 2 - value * scale);
  return { scale, x, y };
}

function picture(size, share, color, behind = "") {
  const { scale, x, y } = placed(size, share);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      ${behind}
      <path transform="translate(${x} ${y}) scale(${scale})" d="${shape}" fill="${color}"/>
    </svg>`,
  );
}

const light = (size) => `
  <defs><radialGradient id="glow" cx="24%" cy="18%" r="92%">
    <stop offset="0%" stop-color="#ffffff"/>
    <stop offset="58%" stop-color="#eef9fd"/>
    <stop offset="100%" stop-color="#d9edf4"/>
  </radialGradient></defs>
  <rect width="${size}" height="${size}" fill="url(#glow)"/>`;

const files = [];
async function save(path, image) {
  const place = new URL(path, here);
  mkdirSync(new URL("./", place), { recursive: true });
  await image.png({ compressionLevel: 9 }).toFile(place.pathname);
  files.push(path);
}

// iPhone and iPad. iOS cuts the corners itself, and the store refuses an icon
// that can be seen through.
const icons = "../ios/BlueDeck/Assets.xcassets/AppIcon.appiconset/";
await save(
  `${icons}icon.png`,
  sharp(picture(1024, 0.72, navy, light(1024))).flatten({ background: "#fff" }),
);
await save(`${icons}icon-dark.png`, sharp(picture(1024, 0.72, "#e6f2f8")));
await save(
  `${icons}icon-tinted.png`,
  sharp(
    picture(1024, 0.72, "#ffffff", '<rect width="1024" height="1024"/>'),
  ).grayscale(),
);
const luminosity = (value) => [{ appearance: "luminosity", value }];
const icon = (filename, appearances) => ({
  ...(appearances && { appearances }),
  filename,
  idiom: "universal",
  platform: "ios",
  size: "1024x1024",
});
const info = { author: "xcode", version: 1 };
const note = (path, content) =>
  writeFileSync(
    new URL(path, here),
    `${JSON.stringify({ ...content, info }, null, 2)}\n`,
  );
note(`${icons}Contents.json`, {
  images: [
    icon("icon.png"),
    icon("icon-dark.png", luminosity("dark")),
    icon("icon-tinted.png", luminosity("tinted")),
  ],
});

// While an app starts: the logo on the colour of the header.
const assets = "../ios/BlueDeck/Assets.xcassets/";
const logo = await sharp(
  read("../../public/bluedeck-logo-wide-premium-transparent.png"),
)
  .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .toBuffer();
for (const times of [1, 2, 3]) {
  await save(
    `${assets}LaunchLogo.imageset/logo@${times}x.png`,
    sharp(logo).resize({ width: 230 * times }),
  );
}
note(`${assets}LaunchLogo.imageset/Contents.json`, {
  images: [1, 2, 3].map((times) => ({
    filename: `logo@${times}x.png`,
    idiom: "universal",
    scale: `${times}x`,
  })),
});
const [red, green, blue] = header.match(/\w\w/g).map((part) => `0x${part}`);
note(`${assets}LaunchColor.colorset/Contents.json`, {
  colors: [
    {
      color: {
        "color-space": "srgb",
        components: { alpha: "1.000", blue, green, red },
      },
      idiom: "universal",
    },
  ],
});
note(`${assets}Contents.json`, {});

// Android draws the mark itself, in the sizes and colours it needs.
const resources = "../android/app/src/main/res/";
function drawable(name, size, share, color) {
  const { scale, x, y } = placed(size, share);
  const place = new URL(`${resources}drawable/${name}.xml`, here);
  mkdirSync(new URL("./", place), { recursive: true });
  const round = (value) => Number(value.toFixed(4));
  writeFileSync(
    place,
    `<?xml version="1.0" encoding="utf-8"?>
<!-- Drawn by mobile/art/draw.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"${
      // Android itself asks for this size while an app starts.
      size > 200
        ? `
    xmlns:tools="http://schemas.android.com/tools"
    tools:ignore="VectorRaster"`
        : ""
    }
    android:width="${size}dp"
    android:height="${size}dp"
    android:viewportWidth="${size}"
    android:viewportHeight="${size}">
    <group
        android:scaleX="${round(scale)}"
        android:scaleY="${round(scale)}"
        android:translateX="${round(x)}"
        android:translateY="${round(y)}">
        <path
            android:fillColor="${color}"
            android:pathData="${shape}" />
    </group>
</vector>
`,
  );
  files.push(`${resources}drawable/${name}.xml`);
}
// A round icon still shows both ends of the wave.
drawable("icon_mark", 108, 0.5, navy);
drawable("notification_mark", 24, 0.94, "#ffffff");
drawable("splash_mark", 288, 0.52, "#e6f2f8");

// The page of the app in Google's store.
await save(
  "store/google-icon.png",
  sharp(picture(512, 0.72, navy, light(512))).flatten({ background: "#fff" }),
);
await save(
  "store/google-banner.png",
  sharp({
    create: { width: 1024, height: 500, channels: 3, background: header },
  }).composite([
    { input: await sharp(logo).resize({ width: 620 }).toBuffer() },
  ]),
);
console.log(files.join("\n"));
