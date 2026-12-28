import { memberPage } from "../../../lib/pageMetadata";
import { MyApplications } from "./MyApplications";

export const generateMetadata = memberPage({
  en: "My applications",
  tr: "Başvurularım",
});

export default async function MyApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string | string[] }>;
}) {
  const { list } = await searchParams;
  return <MyApplications startsWithSaved={list === "saved"} />;
}
