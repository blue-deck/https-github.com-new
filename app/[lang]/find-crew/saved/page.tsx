import { memberPage } from "../../../lib/pageMetadata";
import { SavedCrew } from "./SavedCrew";

export const generateMetadata = memberPage({
  en: "Saved crew",
  tr: "Kaydettiğiniz mürettebat",
});

export default function SavedCrewPage() {
  return <SavedCrew />;
}
