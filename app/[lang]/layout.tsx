import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { notFound } from "next/navigation";
import { FeedbackHost } from "../components/FeedbackHost";
import { LanguageProvider } from "../components/LanguageProvider";
import { PlatformBridge } from "../components/PlatformBridge";
import { MemberTabs } from "../components/site/MemberTabs";
import { SiteHeader } from "../components/site/SiteHeader";
import { WebSessionInactivityGuard } from "../components/WebSessionInactivityGuard";
import { isLanguage, languages } from "../lib/languages";
import { languageOf, siteWords, type PageParams } from "../lib/pageMetadata";
import { BLUEDECK_SITE_URL } from "../lib/site";
import "../globals.css";
import "../pageMotion.css";

const geistSans = Geist({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-geist-sans",
});

const bluedeckLogoUrl = `${BLUEDECK_SITE_URL}/bluedeck-logo-wide-premium-transparent.png`;
const bluedeckSearchIconUrl = `${BLUEDECK_SITE_URL}/bluedeck-search-icon.png`;
const bluedeckSocialCardUrl = `${BLUEDECK_SITE_URL}/share-card-v1.jpg`;

export async function generateMetadata(page: PageParams): Promise<Metadata> {
  const { title, description } = siteWords[await languageOf(page)];
  return {
    metadataBase: new URL(BLUEDECK_SITE_URL),
    applicationName: "BlueDeck",
    title,
    description,
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      title: "BlueDeck",
      statusBarStyle: "default",
    },
    openGraph: {
      title,
      description,
      url: BLUEDECK_SITE_URL,
      siteName: "BlueDeck",
      type: "website",
      images: [{ url: bluedeckSocialCardUrl, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [bluedeckSocialCardUrl],
    },
    other: {
      "mobile-web-app-capable": "yes",
      "apple-mobile-web-app-title": "BlueDeck",
      "msapplication-TileColor": "#071631",
      "msapplication-TileImage": "/mstile-150x150.png",
      "msapplication-config": "/browserconfig.xml",
    },
  };
}

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "BlueDeck",
  url: BLUEDECK_SITE_URL,
  logo: bluedeckLogoUrl,
  image: bluedeckSearchIconUrl,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light",
  themeColor: "#ffffff",
};

/**
 * Runs before anything is painted. A form that is sent before its program has
 * arrived waits for it, see useEarlyForm. In the app on an Android phone the
 * colour of the header goes on behind the clock, as on an iPhone, and Chrome
 * does not offer to translate what speaks the language chosen in it. And the
 * pages are the same for everybody: only this device knows whether somebody is
 * signed in on it.
 */
const beforeFirstPaint = `document.addEventListener("submit", (event) => {
  const { dataset } = event.target;
  if (dataset.early === undefined) return;
  event.preventDefault();
  dataset.early = "sent";
}, true);
if (
  navigator.userAgent.includes("Android") &&
  matchMedia("(display-mode: standalone)").matches
) {
  const colour =
    document.querySelector('meta[name="theme-color"]') ||
    document.head.appendChild(document.createElement("meta"));
  colour.name = "theme-color";
  colour.content = "#041629";
  const translation = document.head.appendChild(document.createElement("meta"));
  translation.name = "google";
  translation.content = "notranslate";
}
try {
  for (const name of Object.keys(localStorage)) {
    if (/^sb-.+-auth-token$/.test(name)) {
      document.documentElement.setAttribute("data-member", "");
    }
  }
} catch {}`;

/** Every page is prepared in both languages, see lib/languageAddresses. */
export function generateStaticParams() {
  return languages.map(({ code }) => ({ lang: code }));
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  return (
    <html
      lang={lang}
      className={geistSans.variable}
      data-build={process.env.BLUEDECK_BUILD}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: beforeFirstPaint }} />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <LanguageProvider pageLanguage={lang}>
          <PlatformBridge />
          <WebSessionInactivityGuard />
          <SiteHeader />
          {children}
          <MemberTabs />
          <FeedbackHost />
        </LanguageProvider>
      </body>
    </html>
  );
}
