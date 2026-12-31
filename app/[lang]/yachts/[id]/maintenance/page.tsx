import { Suspense } from "react";
import { WaitingPage } from "../../../../components/ui/WaitingPage";
import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { MaintenancePage } from "./MaintenancePage";

export const generateMetadata = memberPage({
  en: "Maintenance",
  tr: "Bakım",
});

export const generateStaticParams = onFirstVisit;

export default function Page() {
  // It reads a part of the address that is not known while it is prepared.
  return (
    <Suspense fallback={<WaitingPage width="narrow" />}>
      <MaintenancePage />
    </Suspense>
  );
}
