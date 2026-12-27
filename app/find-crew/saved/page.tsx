import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { SavedCrew } from "./SavedCrew";

export const metadata = createPrivatePageMetadata(
  "Saved crew | BlueDeck",
  "Crew members you saved for later.",
);

export default function SavedCrewPage() {
  return <SavedCrew />;
}
