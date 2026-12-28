import type { ReactNode } from "react";
import { Page, PageHeader } from "../ui/Page";
import { SiteFooter } from "./SiteFooter";

/** A page for everybody: a clear title, the content, and the footer. */
export function PublicPage({
  title,
  intro,
  width,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  width?: "wide" | "narrow";
  children: ReactNode;
}) {
  return (
    <>
      <Page width={width}>
        <PageHeader size="large" title={title} description={intro} />
        {children}
      </Page>
      <SiteFooter />
    </>
  );
}
