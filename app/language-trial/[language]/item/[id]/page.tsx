import { Trial } from "../../Trial";

/** Prepared when somebody opens it for the first time. */
export function generateStaticParams() {
  return [];
}

export default async function Page({
  params,
}: PageProps<"/language-trial/[language]/item/[id]">) {
  const { language, id } = await params;
  return <Trial page={`item ${language} ${id}`} />;
}
