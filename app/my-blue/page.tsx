import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { MyPhotos } from "./MyPhotos";

export const metadata = createPrivatePageMetadata(
  "My photos | BlueDeck",
  "Choose the photos on your profile and in your CV.",
);

export default function MyPhotosPage() {
  return <MyPhotos />;
}
