import { memberPage } from "../../../lib/pageMetadata";
import { InvitationPage } from "./InvitationPage";

export const generateMetadata = memberPage({ en: "Invitation", tr: "Davet" });

export default function Page() {
  return <InvitationPage />;
}
