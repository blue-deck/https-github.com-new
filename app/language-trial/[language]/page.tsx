import { Trial } from "./Trial";

export default async function Page({
  params,
}: PageProps<"/language-trial/[language]">) {
  const { language } = await params;
  return <Trial page={`start ${language}`} />;
}
