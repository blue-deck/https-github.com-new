import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { MyApplications } from "./MyApplications";

export const metadata = createPrivatePageMetadata(
  "My applications | BlueDeck",
  "Your job applications and the job posts you saved.",
);

export default async function MyApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string | string[] }>;
}) {
  const { list } = await searchParams;
  return <MyApplications startsWithSaved={list === "saved"} />;
}
