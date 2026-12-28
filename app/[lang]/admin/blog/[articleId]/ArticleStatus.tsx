"use client";

import { ExternalLink, EyeOff, FilePenLine, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import {
  Button,
  ButtonLink,
  TextButton,
} from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  Facts,
  Pill,
} from "../../../../components/ui/Card";
import { ActionRow, Stack } from "../../../../components/ui/Page";
import { back, deeper } from "../../../../components/ui/PageMotion";
import { Note } from "../../../../components/ui/State";
import {
  adminArticleAddress,
  adminBlogAddress,
  articleStateLabel,
  type AdminArticle,
} from "../../../../lib/adminBlog";
import { blogHref } from "../../../../lib/blog";
import { missingParts } from "../../../../lib/blogDocument";
import { formatDay, formatMoment } from "../../../../lib/dates";
import { confirmAction, notify } from "../../../../lib/feedback";
import { translatePhrase } from "../../../../lib/i18n";
import { languages } from "../../../../lib/languages";
import {
  changeMemberData,
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../../../../lib/memberApi";
import { languageName } from "../articleLanguages";

const copy = {
  en: {
    title: "Article",
    text: {
      draft: "Right now only administrators can see this article.",
      published: "Readers see the article as it stands below.",
      changed:
        "What stands below is only visible to administrators so far. Readers see the previous version until you publish your changes.",
    },
    first: "First published",
    changed: "Last change",
    address: "Address",
    languages: "Language",
    missing: (parts: string) => `Before you can publish it, add: ${parts}.`,
    parts: {
      cover: "cover photo",
      title: "title",
      description: "short description",
      sections: "at least one section",
      section: (number: number) => `heading and text of section ${number}`,
      button: "heading and label of the button",
    },
    complete: "Complete",
    publish: "Publish",
    publishChanges: "Publish changes",
    published: "The article is online.",
    changesPublished: "Your changes are online.",
    edit: "Edit",
    view: "View on the site",
    unpublish: "Take offline",
    unpublishTitle: "Take this article offline?",
    unpublishText:
      "Nobody can read it any more. You can publish it again at any time.",
    unpublished: "The article is offline.",
    delete: "Delete",
    deleteTitle: "Delete this article?",
    deleteText: "It cannot be brought back.",
    deleted: "Article deleted.",
    cancel: "Cancel",
  },
  tr: {
    title: "Yazı",
    text: {
      draft: "Bu yazıyı şu anda yalnızca yöneticiler görüyor.",
      published: "Okuyucular yazıyı aşağıdaki gibi görüyor.",
      changed:
        "Aşağıdaki son hâlini şimdilik yalnızca yöneticiler görüyor. Siz yayınlayana kadar okuyucular önceki hâlini okur.",
    },
    first: "İlk yayın",
    changed: "Son değişiklik",
    address: "Adres",
    languages: "Dil",
    missing: (parts: string) => `Yayınlamak için eksik olanlar: ${parts}.`,
    parts: {
      cover: "kapak fotoğrafı",
      title: "başlık",
      description: "kısa açıklama",
      sections: "en az bir bölüm",
      section: (number: number) => `${number}. bölümün başlığı ve metni`,
      button: "düğmenin başlığı ve yazısı",
    },
    complete: "Tamamla",
    publish: "Yayınla",
    publishChanges: "Değişiklikleri yayınla",
    published: "Yazı yayında.",
    changesPublished: "Değişiklikler yayında.",
    edit: "Düzenle",
    view: "Sitede gör",
    unpublish: "Yayından kaldır",
    unpublishTitle: "Yazı yayından kaldırılsın mı?",
    unpublishText:
      "Yazıyı artık kimse okuyamaz. İstediğiniz zaman yeniden yayınlayabilirsiniz.",
    unpublished: "Yazı yayından kalktı.",
    delete: "Sil",
    deleteTitle: "Bu yazı silinsin mi?",
    deleteText: "Silinen yazı geri getirilemez.",
    deleted: "Yazı silindi.",
    cancel: "Vazgeç",
  },
} as const;

/** Where an article stands, and the next step for it. */
export function ArticleStatus({ article }: { article: AdminArticle }) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState(false);
  const { id, state, document, version } = article;
  const online = state !== "draft";
  const label = articleStateLabel(state, language);
  const address = adminArticleAddress(id);
  const written = languages.filter(({ code }) => document.content[code]);
  const missing = missingParts(document).map(
    ({ part, language: of, number }) => {
      const text =
        part === "section" ? c.parts.section(number ?? 1) : c.parts[part];
      // With one language there is nothing to tell apart.
      return of && written.length > 1
        ? `${text} (${languageName(of, language)})`
        : text;
    },
  );

  async function run(change: () => Promise<void>) {
    setBusy(true);
    try {
      await change();
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
      // The state shown here may be the reason, so it is read again.
      refreshMemberData(adminBlogAddress);
    } finally {
      setBusy(false);
    }
  }

  const show = (action: "publish" | "unpublish", done: string) =>
    run(async () => {
      const saved = await memberApi<{ article: AdminArticle }>(address, {
        method: "PATCH",
        body: { action, version },
      });
      changeMemberData(address, () => saved);
      refreshMemberData(adminBlogAddress);
      // This browser may still hold the pages of the blog as they were.
      router.refresh();
      notify.success(done);
    });

  async function unpublish() {
    const confirmed = await confirmAction({
      title: c.unpublishTitle,
      message: c.unpublishText,
      confirmLabel: c.unpublish,
      cancelLabel: c.cancel,
    });
    if (confirmed) await show("unpublish", c.unpublished);
  }

  async function remove() {
    const confirmed = await confirmAction({
      title: c.deleteTitle,
      message: c.deleteText,
      confirmLabel: c.delete,
      cancelLabel: c.cancel,
    });
    if (!confirmed) return;
    await run(async () => {
      await memberApi(`${address}?version=${version}`, { method: "DELETE" });
      notify.success(c.deleted);
      router.replace("/admin/blog", { transitionTypes: back });
      refreshMemberData(adminBlogAddress);
    });
  }

  return (
    <Card title={c.title} actions={<Pill tone={label.tone}>{label.text}</Pill>}>
      <CardBody>
        <Stack>
          <p>{c.text[state]}</p>
          <Facts
            items={[
              {
                label: c.languages,
                value: written
                  .map(({ code }) => languageName(code, language))
                  .join(", "),
              },
              {
                label: c.first,
                value: formatDay(article.publishedAt, language),
              },
              {
                label: c.changed,
                value: formatMoment(article.updatedAt, language),
              },
              {
                label: c.address,
                value: `bluedeck.app${blogHref(document.slug)}`,
              },
            ]}
          />
          {missing.length ? <Note>{c.missing(missing.join(", "))}</Note> : null}
          <ActionRow>
            {missing.length || state === "published" ? null : (
              <Button
                tone="primary"
                icon={Send}
                pending={busy}
                onClick={() =>
                  void show(
                    "publish",
                    online ? c.changesPublished : c.published,
                  )
                }
              >
                {online ? c.publishChanges : c.publish}
              </Button>
            )}
            <ButtonLink
              href={`/admin/blog/${id}/edit`}
              tone={missing.length ? "primary" : "secondary"}
              icon={FilePenLine}
              transitionTypes={deeper}
            >
              {missing.length ? c.complete : c.edit}
            </ButtonLink>
            {online ? (
              <ButtonLink
                href={blogHref(document.slug)}
                icon={ExternalLink}
                transitionTypes={deeper}
              >
                {c.view}
              </ButtonLink>
            ) : null}
          </ActionRow>
        </Stack>
      </CardBody>
      <CardFooter>
        <ActionRow>
          {online ? (
            <TextButton
              icon={EyeOff}
              tone="danger"
              disabled={busy}
              onClick={() => void unpublish()}
            >
              {c.unpublish}
            </TextButton>
          ) : (
            <TextButton
              icon={Trash2}
              tone="danger"
              disabled={busy}
              onClick={() => void remove()}
            >
              {c.delete}
            </TextButton>
          )}
        </ActionRow>
      </CardFooter>
    </Card>
  );
}
