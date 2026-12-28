import { memberPage } from "../../lib/pageMetadata";
import { ProfilePage } from "./ProfilePage";

export const generateMetadata = memberPage({
  en: "My profile",
  tr: "Profilim",
});

export default function OwnProfilePage() {
  return <ProfilePage />;
}
