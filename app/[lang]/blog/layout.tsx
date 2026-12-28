import { SiteFooter } from "../../components/site/SiteFooter";

export default function GuidesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bd-site-shell">
      <div data-i18n-ignore>{children}</div>
      <SiteFooter />
    </div>
  );
}
