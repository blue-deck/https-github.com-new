import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Trial } from "../../Trial";

/** Made anew for every visit. */
export default async function Page({
  params,
}: PageProps<"/language-trial/[language]/made/[id]">) {
  await connection();
  const { language, id } = await params;
  if (id === "0") notFound();
  return <Trial page={`made ${language} ${id}`} />;
}
