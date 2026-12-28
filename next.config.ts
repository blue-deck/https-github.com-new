import type { NextConfig } from "next";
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
  env: { BLUEDECK_BUILD: build },
  // Sharp loads libvips dynamically; include its native libraries in the
  // serverless bundles for yacht photo reads and writes.
  outputFileTracingIncludes: {
    "/api/yachts": ["./node_modules/@img/sharp-*/lib/**/*"],
    "/api/yachts/*": ["./node_modules/@img/sharp-*/lib/**/*"],
    "/api/admin/blog/media": ["./node_modules/@img/sharp-*/lib/**/*"],
  },
  images: {
    qualities: [75, 90],
    remotePatterns: [{
      protocol: "https",
      hostname: "onftggrmmpvvwgxxzywo.supabase.co",
      pathname: "/storage/v1/object/public/blog-media/**",
    }],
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
      // Yachts no longer wait for an approval.
      {
        source: "/admin/employer-access",
        destination: "/admin/yachts",
        permanent: false,
      },
      // Expiry reminders moved to the documents they belong to.
      {
        source: "/yachts/:id/alerts",
        destination: "/yachts/:id/documents",
        permanent: false,
      },
      {
        source: "/language-trial/:language(en|tr)/:path*",
        destination: "/language-trial/:path*",
        permanent: false,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "bluedeck.app" }],
        destination: "https://www.bluedeck.app/:path*",
        permanent: true,
      },
    ];
  },
  // One address, answered in the language somebody has chosen, otherwise in
  // the one of their browser. For now only for the trial.
  async rewrites() {
    const source = "/language-trial/:path*";
    const chosen = (value: string) =>
      ({ type: "cookie", key: "language", value }) as const;
    const turkishBrowser = {
      type: "header",
      key: "accept-language",
      value: "[Tt][Rr](?:[-,;].*)?",
    } as const;
    return {
      beforeFiles: [
        {
          source,
          has: [chosen("tr")],
          destination: "/language-trial/tr/:path*",
        },
        {
          source,
          has: [chosen("en")],
          destination: "/language-trial/en/:path*",
        },
        {
          source,
          has: [turkishBrowser],
          missing: [chosen("en|tr")],
          destination: "/language-trial/tr/:path*",
        },
        {
          source,
          missing: [chosen("en|tr"), turkishBrowser],
          destination: "/language-trial/en/:path*",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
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
              "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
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
      {
        source: "/management/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }],
      },
    ];
  },
};

export default nextConfig;
