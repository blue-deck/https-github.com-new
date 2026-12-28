import { memberPage, onFirstVisit } from "../../../lib/pageMetadata";
import { ConversationPage } from "../ConversationPage";

export const generateMetadata = memberPage({ en: "Messages", tr: "Mesajlar" });

export const generateStaticParams = onFirstVisit;

export default async function Page({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  return <ConversationPage key={conversationId} id={conversationId} />;
}
