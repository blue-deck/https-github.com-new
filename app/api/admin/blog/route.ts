import type { AdminArticleRow } from "../../../lib/adminBlog";
import {
  adminArticle,
  articleColumns,
  type StoredArticle,
} from "../../../lib/adminBlogServer";
import {
  administratorFailure,
  authenticateAdministrator,
} from "../../../lib/administratorServer";
import { blogAuthor, blogCategories, emptyBlogText } from "../../../lib/blog";
import { blogSlug, readBlogDocument } from "../../../lib/blogDocument";
import { isLanguage } from "../../../lib/languages";
import { readMemberJson } from "../../../lib/memberRequestServer";
import { invalidRequest } from "../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** All articles, those worked on last first. */
export async function GET(request: Request) {
  const member = await authenticateAdministrator(request, "blog", 240);
  if ("response" in member) return member.response;
  const { data, error } = await member.service
    .from("blog_posts")
    .select(articleColumns)
    .order("updated_at", { ascending: false })
    .limit(1000);
  if (error) return administratorFailure("blog_not_loaded", error);

  const articles: AdminArticleRow[] = (data as StoredArticle[])
    .map(adminArticle)
    .filter((article) => article !== null)
    .map(({ id, state, document, updatedAt }) => ({
      id,
      state,
      titles: {
        en: document.content.en?.title,
        tr: document.content.tr?.title,
      },
      categoryId: document.categoryId,
      updatedAt,
    }));
  return privateNextResponse.json({ ok: true, articles });
}

/** Begins an article with its title. The address is made of it. */
export async function POST(request: Request) {
  const member = await authenticateAdministrator(request, "new-article", 60);
  if ("response" in member) return member.response;
  const body = await readMemberJson(request, 4 * 1_024);
  if ("response" in body) return body.response;
  const { title, language } = body.value;
  if (typeof title !== "string" || !title.trim() || !isLanguage(language)) {
    return invalidRequest();
  }

  const name = blogSlug(title) || "article";
  for (let number = 1; number <= 30; number += 1) {
    // Two articles can have the same title, but never the same address.
    const slug =
      number === 1 ? name : blogSlug(`${name.slice(0, 90)} ${number}`);
    const document = readBlogDocument({
      slug,
      categoryId: blogCategories[0],
      coverImage: "",
      author: blogAuthor,
      content: { [language]: { ...emptyBlogText(), title } },
    });
    if (!document) return invalidRequest();
    const { data, error } = await member.service
      .from("blog_posts")
      .insert({
        slug,
        draft: document,
        created_by: member.user.id,
        updated_by: member.user.id,
      })
      .select("id")
      .single();
    if (data) {
      return privateNextResponse.json(
        { ok: true, id: data.id },
        { status: 201 },
      );
    }
    if (error?.code !== "23505") {
      return administratorFailure("article_not_created", error);
    }
  }
  return administratorFailure("article_not_created", { code: "23505" });
}
