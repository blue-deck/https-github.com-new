import { Suspense } from "react";
import { WaitingPage } from "../../../../components/ui/WaitingPage";
import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { InventoryPage } from "./InventoryPage";

export const generateMetadata = memberPage({
  en: "Inventory",
  tr: "Envanter",
});

export const generateStaticParams = onFirstVisit;

export default function Page() {
  // It reads a part of the address that is not known while it is prepared.
  return (
    <Suspense fallback={<WaitingPage width="narrow" />}>
      <InventoryPage />
    </Suspense>
  );
}
