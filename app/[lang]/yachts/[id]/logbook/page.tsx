import { Suspense } from "react";
import { WaitingPage } from "../../../../components/ui/WaitingPage";
import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { LogbookPage } from "./LogbookPage";

export const generateMetadata = memberPage({
  en: "Logbook",
  tr: "Seyir defteri",
});

export const generateStaticParams = onFirstVisit;

export default function Page() {
  // It reads a part of the address that is not known while it is prepared.
  return (
    <Suspense fallback={<WaitingPage width="narrow" />}>
      <LogbookPage />
    </Suspense>
  );
}
