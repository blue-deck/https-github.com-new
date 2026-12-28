"use client";

import { Eye, Languages, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { Button, TextButton } from "../../../../../components/ui/Button";
import { Card, CardBody } from "../../../../../components/ui/Card";
import {
  Field,
  Fields,
  FormActions,
  FormError,
  Segments,
} from "../../../../../components/ui/Form";
import { Stack } from "../../../../../components/ui/Page";
import { back } from "../../../../../components/ui/PageMotion";
import { PhotoField } from "../../../../../components/ui/PhotoField";
import { EmptyState } from "../../../../../components/ui/State";
import {
  adminArticleAddress,
  adminBlogAddress,
  coverMinimum,
  type AdminArticle,
} from "../../../../../lib/adminBlog";
import {
  blogCategories,
  blogCategoryNames,
  type BlogCategoryId,
  type BlogDocument,
} from "../../../../../lib/blog";
import { blogSlug } from "../../../../../lib/blogDocument";
import {
  articleForm,
  articleFrom,
  newTextForm,
  type ArticleTextForm,
} from "../../../../../lib/blogForm";
import { confirmAction, notify } from "../../../../../lib/feedback";
import { translatePhrase } from "../../../../../lib/i18n";
import type { Language } from "../../../../../lib/languages";
import {
  changeMemberData,
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../../../../../lib/memberApi";
import { useUnsavedChangesGuard } from "../../../../../lib/useUnsavedChangesGuard";
import { articleLanguages, languageName } from "../../articleLanguages";
import { ArticleTextFields } from "./ArticleTextFields";

const copy = {
  en: {
    about: "Cover and topic",
    cover: "Cover photo",
    coverHint: `Choose a wide photo with at least ${coverMinimum.width} pixels from left to right.`,
    topic: "Topic",
    language: "Language of the article",
    none: (language: string) => `This article has no ${language} text`,
    noneText: (other: string) =>
      `Until there is one, readers in this language see the ${other} text.`,
    add: (language: string) => `Add ${language} text`,
    remove: (language: string) => `Remove the ${language} text`,
    removeTitle: (language: string) => `Remove the ${language} text?`,
    removeText: "It is gone for good as soon as you save the article.",
    removeConfirm: "Remove",
    cancel: "Cancel",
    save: "Save",
    preview: "Save and preview",
    saved: "Article saved.",
    leaveTitle: "Leave without saving?",
    leaveText: "What you typed here will be lost.",
    leave: "Leave",
    stay: "Stay here",
  },
  tr: {
    about: "Kapak ve konu",
    cover: "Kapak fotoğrafı",
    coverHint: `Yatay bir fotoğraf seçin; en az ${coverMinimum.width} piksel genişliğinde olsun.`,
    topic: "Konu",
    language: "Yazının dili",
    none: (language: string) => `Bu yazının ${language} metni yok`,
    noneText: (other: string) =>
      `Siz ekleyene kadar bu dildeki okuyucular ${other} metni görür.`,
    add: (language: string) => `${language} metin ekle`,
    remove: (language: string) => `${language} metni kaldır`,
    removeTitle: (language: string) => `${language} metin kaldırılsın mı?`,
    removeText: "Yazıyı kaydettiğinizde bu metin kalıcı olarak silinir.",
    removeConfirm: "Kaldır",
    cancel: "Vazgeç",
    save: "Kaydet",
    preview: "Kaydet ve önizle",
    saved: "Yazı kaydedildi.",
    leaveTitle: "Kaydetmeden çıkılsın mı?",
    leaveText: "Burada yazdıklarınız kaybolacak.",
    leave: "Çık",
    stay: "Burada kal",
  },
} as const;

/** Two equal articles are written alike, whatever the form made of them. */
const asSaved = (document: BlogDocument) =>
  JSON.stringify(articleFrom(articleForm(document), document));

/** The form of an article. It saves the working copy and never publishes. */
export function ArticleEditor({ article }: { article: AdminArticle }) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const [start, setStart] = useState(article);
  const [form, setForm] = useState(() => articleForm(article.document));
  const [cover, setCover] = useState<File | string>(
    article.document.coverImage,
  );
  const [written, setWritten] = useState<Language>(() =>
    article.document.content[language]
      ? language
      : article.document.content.en
        ? "en"
        : "tr",
  );
  const [saving, setSaving] = useState<"stay" | "leave" | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [failure, setFailure] = useState("");

  const document = articleFrom(form, {
    ...start.document,
    coverImage: cover instanceof File ? start.document.coverImage : cover,
  });
  const dirty =
    cover instanceof File ||
    JSON.stringify(document) !== asSaved(start.document);

  // The page may still have shown an older state while this one was loading.
  if (article.version > start.version && !dirty && !saving) {
    setStart(article);
    setForm(articleForm(article.document));
    setCover(article.document.coverImage);
  }

  useUnsavedChangesGuard(dirty && saving !== "leave", {
    title: c.leaveTitle,
    message: c.leaveText,
    confirmLabel: c.leave,
    cancelLabel: c.stay,
  });

  const text = form.content[written];
  const other = articleLanguages.find(({ value }) => value !== written)?.value;
  const inBoth = Boolean(text && other && form.content[other]);

  function changeText(change: Partial<ArticleTextForm>) {
    setForm((current) => {
      const before = current.content[written];
      if (!before) return current;
      const content = {
        ...current.content,
        [written]: { ...before, ...change },
      };
      // The address follows the title until somebody writes their own, or the
      // first reader knows it.
      const follows =
        !start.publishedAt && current.slug === blogSlug(before.title);
      const slug =
        change.title !== undefined && follows
          ? blogSlug(change.title)
          : current.slug;
      return { ...current, content, slug };
    });
  }

  async function removeText() {
    const name = languageName(written, language);
    const confirmed = await confirmAction({
      title: c.removeTitle(name),
      message: c.removeText,
      confirmLabel: c.removeConfirm,
      cancelLabel: c.cancel,
    });
    if (!confirmed || !other) return;
    setForm((current) => ({
      ...current,
      content: { ...current.content, [written]: undefined },
    }));
    setWritten(other);
  }

  async function save(then: "stay" | "leave") {
    if (saving || preparing) return;
    setFailure("");
    const preview = () =>
      router.push(`/admin/blog/${start.id}`, { transitionTypes: back });
    if (!dirty) {
      if (then === "leave") preview();
      return;
    }
    setSaving(then);
    const body = new FormData();
    body.set("version", String(start.version));
    body.set("document", JSON.stringify(document));
    if (cover instanceof File) body.set("cover", cover);
    try {
      const address = adminArticleAddress(start.id);
      const saved = await memberApi<{ article: AdminArticle }>(address, {
        method: "PUT",
        body,
      });
      changeMemberData(address, () => saved);
      refreshMemberData(adminBlogAddress);
      notify.success(c.saved);
      if (then === "leave") {
        preview();
        return;
      }
      setStart(saved.article);
      // Whoever went on meanwhile keeps what they have typed or chosen.
      setCover((current) =>
        current === cover ? saved.article.document.coverImage : current,
      );
      setSaving(null);
    } catch (error) {
      setFailure(translatePhrase(memberApiMessage(error), language));
      setSaving(null);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save("stay");
      }}
    >
      <Stack>
        <Card title={c.about}>
          <CardBody>
            <Fields>
              <PhotoField
                wide
                label={c.cover}
                hint={c.coverHint}
                alt={c.cover}
                photo={cover}
                onChange={setCover}
                onPreparing={setPreparing}
              />
              <Field label={c.topic}>
                {(control) => (
                  <select
                    {...control}
                    value={form.categoryId}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        categoryId: event.target.value as BlogCategoryId,
                      }))
                    }
                  >
                    {blogCategories.map((id) => (
                      <option key={id} value={id}>
                        {blogCategoryNames[language][id]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </Fields>
          </CardBody>
        </Card>

        <Segments
          label={c.language}
          options={articleLanguages}
          value={written}
          onChange={setWritten}
        />
        {text ? (
          <ArticleTextFields
            key={written}
            language={written}
            text={text}
            onChange={changeText}
            address={{
              slug: form.slug,
              fixed: Boolean(start.publishedAt),
              onChange: (slug) => setForm((current) => ({ ...current, slug })),
            }}
          />
        ) : (
          <EmptyState
            icon={Languages}
            title={c.none(languageName(written, language))}
            action={
              <Button
                tone="primary"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    content: { ...current.content, [written]: newTextForm() },
                  }))
                }
              >
                {c.add(languageName(written, language))}
              </Button>
            }
          >
            {other ? c.noneText(languageName(other, language)) : null}
          </EmptyState>
        )}

        {inBoth ? (
          <div>
            <TextButton tone="danger" onClick={() => void removeText()}>
              {c.remove(languageName(written, language))}
            </TextButton>
          </div>
        ) : null}
        <FormError message={failure} />
      </Stack>
      <FormActions stay>
        <Button
          type="submit"
          icon={Save}
          pending={saving === "stay"}
          disabled={!dirty || saving !== null || preparing}
        >
          {c.save}
        </Button>
        <Button
          tone="primary"
          icon={Eye}
          pending={saving === "leave"}
          disabled={saving !== null || preparing}
          onClick={() => void save("leave")}
        >
          {c.preview}
        </Button>
      </FormActions>
    </form>
  );
}
