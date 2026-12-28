import { memberPage } from "../../lib/pageMetadata";
import { Messages } from "./Messages";

export const generateMetadata = memberPage({ en: "Messages", tr: "Mesajlar" });

export default function MessagesPage() {
  return <Messages />;
}
