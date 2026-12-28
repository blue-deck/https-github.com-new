import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { EditArticle } from "./EditArticle";

export const generateMetadata = memberPage({
  en: "Edit article",
  tr: "Yazıyı düzenle",
});

export const generateStaticParams = onFirstVisit;

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ articleId: string }>;
}) {
  return <EditArticle articleId={(await params).articleId} />;
}
