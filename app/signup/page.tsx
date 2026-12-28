import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { ChooseAccountType } from "./ChooseAccountType";

export const metadata = createPrivatePageMetadata(
  "Create an account | BlueDeck",
  "Open a BlueDeck account as crew, captain, yacht owner or yacht management.",
);

export default function SignupPage() {
  return <ChooseAccountType />;
}
