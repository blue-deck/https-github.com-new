import { Suspense } from "react";
import { WaitingPage } from "../../../../../components/ui/WaitingPage";
import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { NewChecklistPage } from "./NewChecklistPage";

export const generateMetadata = memberPage({
  en: "New checklist",
  tr: "Yeni kontrol listesi",
});

export const generateStaticParams = onFirstVisit;

export default function Page() {
  // It reads a part of the address that is not known while it is prepared.
  return (
    <Suspense fallback={<WaitingPage width="narrow" />}>
      <NewChecklistPage />
    </Suspense>
  );
}
