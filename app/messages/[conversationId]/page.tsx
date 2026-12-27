import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { ConversationPage } from "../ConversationPage";

export const metadata = createPrivatePageMetadata(
  "Messages | BlueDeck",
  "Your conversation on BlueDeck.",
);

export default async function Page({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  return <ConversationPage key={conversationId} id={conversationId} />;
}
