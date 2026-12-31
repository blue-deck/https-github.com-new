import type { NextConfig } from "next";
import {
  languageRedirects,
  languageRewrites,
} from "./app/lib/languageAddresses";
import { resolveLocalDevelopmentUrl } from "./app/lib/supabaseConfig";

// Empty in every production build; see resolveLocalDevelopmentUrl.
const localBackendSource = resolveLocalDevelopmentUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
);

const scriptSources = [
  "'self'",
  "'unsafe-inline'",
  ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
  "https://challenges.cloudflare.com",
].join(" ");

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "manifest-src 'self'",
  `script-src ${scriptSources}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  joinSources(
    "img-src 'self' data: blob: https://onftggrmmpvvwgxxzywo.supabase.co",
    localBackendSource,
  ),
  "media-src 'self' data: blob:",
  joinSources(
    "connect-src 'self' https://onftggrmmpvvwgxxzywo.supabase.co wss://onftggrmmpvvwgxxzywo.supabase.co https://geocoding-api.open-meteo.com https://challenges.cloudflare.com",
    localBackendSource,
  ),
  "frame-src 'self' blob: https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "upgrade-insecure-requests",
].join("; ");

function joinSources(...sources: string[]) {
  return sources.filter(Boolean).join(" ");
}

// The page a device keeps belongs to the build it came from. Next.js writes
// this mark into the pages while it builds them.
const build =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.WORKERS_CI_COMMIT_SHA ||
  Date.now().toString(36);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: {
    BLUEDECK_BUILD: build,
    // A browser has to begin with the year that stands in the page.
    BLUEDECK_YEAR: String(new Date().getFullYear()),
  },
  // Sharp loads libvips dynamically; include its native libraries in the
  // serverless bundles that read and write photos.
  outputFileTracingIncludes: {
    "/api/yachts": ["./node_modules/@img/sharp-*/lib/**/*"],
    "/api/yachts/*": ["./node_modules/@img/sharp-*/lib/**/*"],
    "/api/yachts/*/photos": ["./node_modules/@img/sharp-*/lib/**/*"],
    "/api/admin/blog/*": ["./node_modules/@img/sharp-*/lib/**/*"],
    "/api/photos/*": ["./node_modules/@img/sharp-*/lib/**/*"],
  },
  images: {
    qualities: [75, 90],
    remotePatterns: [{
      protocol: "https",
      hostname: "onftggrmmpvvwgxxzywo.supabase.co",
      pathname: "/storage/v1/object/public/blog-media/**",
    },
    // A cover that was uploaded to the backend on this computer.
    ...(localBackendSource
      ? [new URL("/storage/v1/object/public/blog-media/**", localBackendSource)]
      : [])],
    dangerouslyAllowLocalIP: Boolean(localBackendSource),
  },
  async redirects() {
    return [
      {
        source: "/manifest.json",
        destination: "/manifest.webmanifest",
        permanent: true,
      },
      {
        source: "/site.webmanifest",
        destination: "/manifest.webmanifest",
        permanent: true,
      },
      // Contract Studio was retired; keep old bookmarks and emails working.
      {
        source: "/contracts",
        destination: "/dashboard",
        permanent: false,
      },
      {
        source: "/yachts/:id/contract-studio",
        destination: "/yachts/:id",
        permanent: false,
      },
      {
        source: "/contact",
        destination: "/support",
        permanent: true,
      },
      // The features and the blog had other names, the first articles too.
      ...["/yacht-os", "/services", "/management"].map((source) => ({
        source,
        destination: "/features",
        permanent: true,
      })),
      ...[
        ["crew-cv-hazirlama", "yacht-crew-cv"],
        ["teknede-ilk-hafta", "first-week-onboard"],
      ].map(([former, slug]) => ({
        source: `/guides/${former}`,
        destination: `/blog/${slug}`,
        permanent: true,
      })),
      {
        source: "/guides/:path*",
        destination: "/blog/:path*",
        permanent: true,
      },
      // Opening an account has its own pages now.
      {
        source: "/login",
        has: [
          { type: "query", key: "mode", value: "signup" },
          {
            type: "query",
            key: "role",
            value: "(?<role>crew|captain|owner|management)",
          },
        ],
        destination: "/signup/:role",
        permanent: false,
      },
      {
        source: "/login",
        has: [{ type: "query", key: "mode", value: "signup" }],
        destination: "/signup",
        permanent: false,
      },
      // The own photos moved to the profile they belong to.
      {
        source: "/my-blue",
        destination: "/profile/photos",
        permanent: true,
      },
      // The crew opens the same page of a yacht as its captain.
      {
        source: "/crew/tasks/yachts/:id",
        destination: "/yachts/:id",
        permanent: true,
      },
      // Expiry reminders moved to the documents they belong to.
      {
        source: "/yachts/:id/alerts",
        destination: "/yachts/:id/documents",
        permanent: false,
      },
      ...languageRedirects(),
      {
        source: "/:path*",
        has: [{ type: "host", value: "bluedeck.app" }],
        destination: "https://www.bluedeck.app/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return languageRewrites();
  },
  async headers() {
    return [
      {
        source: "/media/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
      {
        source: "/auth/confirm",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/reset-password",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/api/auth/recovery/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
