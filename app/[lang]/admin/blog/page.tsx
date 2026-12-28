import { memberPage } from "../../../lib/pageMetadata";
import { AdminBlogPage } from "./AdminBlogPage";

export const generateMetadata = memberPage({
  en: "Blog administration",
  tr: "Blog yönetimi",
});

export default function BlogAdministrationPage() {
  return <AdminBlogPage />;
}
