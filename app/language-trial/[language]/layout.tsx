import type { Metadata } from "next";
import { notFound } from "next/navigation";

// A small trial: one address, answered in the language of the visitor. It
// shows that the hosting handles this the way the framework describes, and it
// goes away as soon as the real pages work like this.

export function generateStaticParams() {
  return [{ language: "en" }, { language: "tr" }];
}

export const metadata: Metadata = {
  title: "Language trial | BlueDeck",
  robots: { index: false, follow: false },
};

export default async function Layout({
  children,
  params,
}: LayoutProps<"/language-trial/[language]">) {
  const { language } = await params;
  if (language !== "en" && language !== "tr") notFound();
  return <main style={{ padding: 24 }}>{children}</main>;
}
