import localFont from "next/font/local";
import { HomePage } from "../components/home/HomePage";
import { homePageContent } from "../lib/homePageServer";
import { publicPage, siteWords } from "../lib/pageMetadata";

// Prepared ahead, so that it opens at once. What changes on it renews it, see
// pageRenewal; job posts that run out are gone a few minutes later.
export const dynamic = "force-static";
export const revalidate = 300;

const displayFont = localFont({
  src: "../fonts/michroma/Michroma-Regular.ttf",
  weight: "400",
  display: "swap",
  variable: "--font-bluedeck-display",
});

export const generateMetadata = publicPage("/", siteWords);

export default async function Home() {
  const content = await homePageContent();
  return <HomePage {...content} displayFont={displayFont.variable} />;
}
