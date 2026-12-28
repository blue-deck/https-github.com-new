import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { coverMinimum } from "../../../../lib/adminBlog";
import {
  adminArticle,
  articleColumns,
  coverBucket,
  coversOf,
  forgetCovers,
  type StoredArticle,
} from "../../../../lib/adminBlogServer";
import {
  administratorFailure,
  authenticateAdministrator,
} from "../../../../lib/administratorServer";
import type { BlogDocument } from "../../../../lib/blog";
import {
  blogDocumentBytes,
  missingParts,
  readBlogDocument,
  uploadedCoverFile,
  uploadedCoverLink,
} from "../../../../lib/blogDocument";
import {
  apiFailure,
  readMemberJson,
  type MemberRequest,
} from "../../../../lib/memberRequestServer";
import { invalidRequest } from "../../../../lib/memberSubjectsServer";
import { renewBlog } from "../../../../lib/pageRenewal";
import { readPhotoFile } from "../../../../lib/photoFileServer";
import { photoFileLimit } from "../../../../lib/photoFiles";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { readLimitedForm } from "../../../../lib/requestBodyServer";

export const runtime = "nodejs";

type Context = { params: Promise<{ articleId: string }> };

/** One article with its working copy. */
export async function GET(request: Request, context: Context) {
  const opened = await openArticle(request, context);
  return "response" in opened
    ? opened.response
    : privateNextResponse.json({ ok: true, article: opened.article });
}

/** Saves the working copy, together with a new cover. Readers see nothing of it. */
export async function PUT(request: Request, context: Context) {
  const opened = await openArticle(request, context);
  if ("response" in opened) return opened.response;
  const { member, row, article } = opened;

  const read = await readLimitedForm(
    request,
    photoFileLimit + blogDocumentBytes + 8 * 1_024,
  );
  if (!read.ok) {
    return read.error === "too-large" ? articleTooLong() : invalidRequest();
  }
  const document = documentIn(read.form.get("document"));
  if (document === "too-long") return articleTooLong();
  if (!document) return invalidRequest();
  if (read.form.get("version") !== String(article.version)) return changed();
  const { coverImage, slug } = document;
  if (
    (article.publishedAt && slug !== article.document.slug) ||
    // An uploaded cover belongs to one article only.
    (uploadedCoverFile(coverImage) && !coversOf(row).includes(coverImage))
  ) {
    return invalidRequest();
  }

  const photo = read.form.get("cover");
  const cover = photo instanceof File ? await storeCover(member, photo) : null;
  if (cover && "response" in cover) return cover.response;
  if (cover) document.coverImage = cover.link;
  const saved = await update(member, row, { slug, draft: document });
  if ("response" in saved && cover) {
    await forgetCovers(member.service, [cover.link]);
  }
  return answer(saved);
}

/** Shows the working copy to everybody, or takes the article offline. */
export async function PATCH(request: Request, context: Context) {
  const opened = await openArticle(request, context);
  if ("response" in opened) return opened.response;
  const { member, row, article } = opened;

  const body = await readMemberJson(request, 1_024);
  if ("response" in body) return body.response;
  const { version, action } = body.value;
  if (action !== "publish" && action !== "unpublish") return invalidRequest();
  if (version !== article.version) return changed();
  if (action === "publish" && missingParts(article.document).length) {
    return apiFailure("This article is not complete yet.", 400, "incomplete");
  }

  const now = new Date().toISOString();
  const saved = await update(
    member,
    row,
    action === "publish"
      ? {
          status: "published",
          published: article.document,
          published_at: article.publishedAt || now,
          published_updated_at: now,
        }
      : { status: "draft" },
  );
  if (!("response" in saved)) renewBlog();
  return answer(saved);
}

/** Deletes an article that nobody can read. */
export async function DELETE(request: Request, context: Context) {
  const opened = await openArticle(request, context);
  if ("response" in opened) return opened.response;
  const { member, row, article } = opened;
  if (
    new URL(request.url).searchParams.get("version") !== String(article.version)
  ) {
    return changed();
  }
  // Whoever publishes it at this moment wins.
  const { data, error } = await member.service
    .from("blog_posts")
    .delete()
    .eq("id", article.id)
    .eq("version", article.version)
    .neq("status", "published")
    .select("id");
  if (error) return administratorFailure("article_not_deleted", error);
  if (!data.length) return changed();
  await forgetCovers(member.service, coversOf(row));
  return privateNextResponse.json({ ok: true });
}

async function openArticle(request: Request, { params }: Context) {
  const member = await authenticateAdministrator(request, "article", 300);
  if ("response" in member) return member;
  const { articleId } = await params;
  if (!isCanonicalUuid(articleId)) return { response: missing() };
  const { data, error } = await member.service
    .from("blog_posts")
    .select(articleColumns)
    .eq("id", articleId)
    .maybeSingle();
  if (error) {
    return { response: administratorFailure("article_not_loaded", error) };
  }
  const row = data as StoredArticle | null;
  const article = row && adminArticle(row);
  return article ? { member, row, article } : { response: missing() };
}

/** Changes an article as long as it is still the one that was opened. */
async function update(
  { service, user }: MemberRequest,
  row: StoredArticle,
  change: Record<string, unknown>,
) {
  const { data, error } = await service
    .from("blog_posts")
    .update({ ...change, updated_by: user.id })
    .eq("id", row.id)
    .eq("version", row.version)
    .select(articleColumns)
    .maybeSingle();
  if (error?.code === "23505") {
    return {
      response: apiFailure(
        "Another article already has this address. Choose another one.",
        409,
        "slug_taken",
      ),
    };
  }
  if (error) {
    return { response: administratorFailure("article_not_saved", error) };
  }
  if (!data) return { response: changed() };
  const saved = data as StoredArticle;
  await forgetCovers(service, coversOf(row), coversOf(saved));
  return { row: saved };
}

function answer(saved: { row: StoredArticle } | { response: Response }) {
  return "response" in saved
    ? saved.response
    : privateNextResponse.json({ ok: true, article: adminArticle(saved.row) });
}

async function storeCover(
  { service }: MemberRequest,
  file: File,
): Promise<{ link: string } | { response: Response }> {
  const photo = await readPhotoFile(file);
  if ("error" in photo) {
    return { response: apiFailure(photo.error, photo.status, photo.code) };
  }
  if (photo.width < coverMinimum.width || photo.height < coverMinimum.height) {
    return {
      response: apiFailure(
        "This photo is too small for a cover. Choose one that is at least 800 pixels wide.",
        400,
        "cover_too_small",
      ),
    };
  }
  const name = `${crypto.randomUUID()}.webp`;
  const { error } = await service.storage
    .from(coverBucket)
    .upload(name, photo.picture, {
      contentType: "image/webp",
      // Every cover has a name of its own, so it never changes.
      cacheControl: "31536000",
      upsert: false,
    });
  return error
    ? { response: administratorFailure("cover_not_stored", error) }
    : { link: uploadedCoverLink(name) };
}

function documentIn(field: unknown): BlogDocument | "too-long" | null {
  if (typeof field !== "string") return null;
  if (new TextEncoder().encode(field).length > blogDocumentBytes) {
    return "too-long";
  }
  try {
    return readBlogDocument(JSON.parse(field));
  } catch {
    return null;
  }
}

function missing() {
  return apiFailure("This article no longer exists.", 404, "not_found");
}

function changed() {
  return apiFailure(
    "This article was changed in another window. Reload the page and try again.",
    409,
    "changed",
  );
}

function articleTooLong() {
  return apiFailure(
    "This article is too long. Make two articles out of it.",
    413,
    "too_large",
  );
}
