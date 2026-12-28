import { NotFoundPage } from "../components/NotFoundPage";
import { memberPage } from "../lib/pageMetadata";

export const generateMetadata = memberPage({
  en: "Page not found",
  tr: "Sayfa bulunamadı",
});

export default function NotFound() {
  return <NotFoundPage />;
}
