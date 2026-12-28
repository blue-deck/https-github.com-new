"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import {
  Field,
  FieldGroup,
  Fields,
  Segments,
} from "../../../components/ui/Form";
import { deeper } from "../../../components/ui/PageMotion";
import { adminBlogAddress } from "../../../lib/adminBlog";
import { blogLimits } from "../../../lib/blogDocument";
import { translatePhrase } from "../../../lib/i18n";
import type { Language } from "../../../lib/languages";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../../../lib/memberApi";
import { articleLanguages } from "./articleLanguages";

const copy = {
  en: {
    title: "New article",
    text: "You write the text on the next page. Nobody sees it before you publish it.",
    name: "Title",
    missing: "Write a title.",
    language: "Language of the article",
    hint: "You can add the other language later.",
    cancel: "Cancel",
    begin: "Begin",
  },
  tr: {
    title: "Yeni yazı",
    text: "Metni bir sonraki sayfada yazarsınız. Siz yayınlayana kadar kimse görmez.",
    name: "Başlık",
    missing: "Bir başlık yazın.",
    language: "Yazının dili",
    hint: "Diğer dili sonra ekleyebilirsiniz.",
    cancel: "Vazgeç",
    begin: "Başla",
  },
} as const;

/** An article begins with its title; from then on it is stored as a draft. */
export function NewArticleDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const [title, setTitle] = useState("");
  const [written, setWritten] = useState<Language>(language);
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  async function begin() {
    if (!title.trim()) {
      setProblem(c.missing);
      return;
    }
    setProblem("");
    setSaving(true);
    try {
      const { id } = await memberApi<{ id: string }>(adminBlogAddress, {
        method: "POST",
        body: { title, language: written },
      });
      refreshMemberData(adminBlogAddress);
      router.push(`/admin/blog/${id}/edit`, { transitionTypes: deeper });
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={c.title}
      description={c.text}
      busy={saving}
      onClose={onClose}
      onSubmit={() => void begin()}
      footer={
        <>
          <Button tone="quiet" disabled={saving} onClick={onClose}>
            {c.cancel}
          </Button>
          <Button type="submit" tone="primary" pending={saving}>
            {c.begin}
          </Button>
        </>
      }
    >
      <Fields>
        <Field label={c.name} error={problem}>
          {(control) => (
            <input
              {...control}
              data-autofocus
              lang={written}
              value={title}
              maxLength={blogLimits.title}
              disabled={saving}
              autoComplete="off"
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <FieldGroup label={c.language} hint={c.hint}>
          <Segments
            label={c.language}
            options={articleLanguages}
            value={written}
            onChange={setWritten}
          />
        </FieldGroup>
      </Fields>
    </Dialog>
  );
}
