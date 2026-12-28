import { Trial } from "../Trial";

export default async function Page({
  params,
}: PageProps<"/language-trial/[language]/second">) {
  const { language } = await params;
  return <Trial page={`second ${language}`} />;
}
