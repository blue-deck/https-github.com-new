import { Suspense } from "react";
import { WaitingPage } from "../../../components/ui/WaitingPage";
import { memberPage } from "../../../lib/pageMetadata";
import { TasksPage } from "./TasksPage";

export const generateMetadata = memberPage({
  en: "My tasks",
  tr: "Görevlerim",
});

export default function Page() {
  // It reads a part of the address that is not known while it is prepared.
  return (
    <Suspense fallback={<WaitingPage width="narrow" />}>
      <TasksPage />
    </Suspense>
  );
}
