import type { MetadataRoute } from "next";
import { headers } from "next/headers";

const texts = {
  en: {
    description: "Yacht jobs, crew and the work on board in one place.",
    jobs: "Jobs",
    messages: "Messages",
    notifications: "Notifications",
  },
  tr: {
    description: "Yat işleri, mürettebat ve teknedeki işler tek yerde.",
    jobs: "İş ilanları",
    messages: "Mesajlar",
    notifications: "Bildirimler",
  },
} as const;

// Keep this revision aligned with public/sw.js when the icons change.
const pwaAssetRevision = "2026-08-01-1";

const icon = (
  file: string,
  size: number,
  purpose: "any" | "maskable" = "any",
) => ({
  src: `/${file}.png?v=${pwaAssetRevision}`,
  sizes: `${size}x${size}`,
  type: "image/png",
  purpose,
});

/** What BlueDeck is called on a home screen, and where it opens. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // This request carries nothing but the language of the device.
  const spoken = (await headers()).get("accept-language") || "";
  const language = /^\s*tr\b/i.test(spoken) ? "tr" : "en";
  const c = texts[language];
  const shortcut = (name: string, url: string, picture: string) => ({
    name,
    url,
    icons: [icon(picture, 96)],
  });
  return {
    name: "BlueDeck",
    short_name: "BlueDeck",
    description: c.description,
    // Devices that have BlueDeck already know it under this name.
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    lang: language,
    dir: "ltr",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f5f8fb",
    theme_color: "#ffffff",
    categories: ["business", "productivity"],
    prefer_related_applications: false,
    icons: [
      icon("app-icon-192", 192),
      icon("app-icon-512", 512),
      icon("app-icon-maskable-192", 192, "maskable"),
      icon("app-icon-maskable-512", 512, "maskable"),
    ],
    shortcuts: [
      shortcut(c.jobs, "/jobs", "shortcut-jobs"),
      shortcut(c.messages, "/messages", "shortcut-messages"),
      shortcut(c.notifications, "/notifications", "shortcut-notifications"),
    ],
  };
}
