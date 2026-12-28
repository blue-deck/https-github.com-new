import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { AdminArticlePage } from "./AdminArticlePage";

export const generateMetadata = memberPage({
  en: "Blog article",
  tr: "Blog yazısı",
});

export const generateStaticParams = onFirstVisit;

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ articleId: string }>;
}) {
  return <AdminArticlePage articleId={(await params).articleId} />;
}
