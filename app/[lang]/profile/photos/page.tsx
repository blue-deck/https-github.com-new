import { memberPage } from "../../../lib/pageMetadata";
import { MyPhotos } from "./MyPhotos";

export const generateMetadata = memberPage({
  en: "My photos",
  tr: "Fotoğraflarım",
});

export default function MyPhotosPage() {
  return <MyPhotos />;
}
