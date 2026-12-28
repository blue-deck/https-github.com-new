"use client";

import { ArrowDown, ArrowUp, ListPlus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { useLanguage } from "../../../../../components/LanguageProvider";
import {
  Button,
  IconButton,
  TextButton,
} from "../../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  CardSection,
} from "../../../../../components/ui/Card";
import { Field, Fields } from "../../../../../components/ui/Form";
import { blogLimits } from "../../../../../lib/blogDocument";
import { newSection, type SectionForm } from "../../../../../lib/blogForm";
import { confirmAction } from "../../../../../lib/feedback";
import type { Language } from "../../../../../lib/languages";

const copy = {
  en: {
    title: "Sections",
    section: (number: number) => `Section ${number}`,
    up: (number: number) => `Move section ${number} up`,
    down: (number: number) => `Move section ${number} down`,
    remove: (number: number) => `Remove section ${number}`,
    removeTitle: (number: number) => `Remove section ${number}?`,
    removeText: "It is gone for good as soon as you save the article.",
    removeConfirm: "Remove",
    cancel: "Cancel",
    heading: "Heading",
    text: "Text",
    hint: "Every new line of the text begins a new paragraph.",
    points: "Points",
    pointsHint: "One line for each point. They stand below the text.",
    addPoints: "Add points",
    add: "Add section",
  },
  tr: {
    title: "Bölümler",
    section: (number: number) => `${number}. bölüm`,
    up: (number: number) => `${number}. bölümü yukarı taşı`,
    down: (number: number) => `${number}. bölümü aşağı taşı`,
    remove: (number: number) => `${number}. bölümü kaldır`,
    removeTitle: (number: number) => `${number}. bölüm kaldırılsın mı?`,
    removeText: "Yazıyı kaydettiğinizde bu bölüm kalıcı olarak silinir.",
    removeConfirm: "Kaldır",
    cancel: "Vazgeç",
    heading: "Başlık",
    text: "Metin",
    hint: "Metindeki her yeni satır yeni bir paragraf olur.",
    points: "Maddeler",
    pointsHint: "Her satıra bir madde yazın. Metnin altında görünürler.",
    addPoints: "Madde ekle",
    add: "Bölüm ekle",
  },
} as const;

/** The sections of an article, one below the other as they are read. */
export function SectionFields({
  written,
  sections,
  onChange,
}: {
  /** In which language they are written. */
  written: Language;
  sections: SectionForm[];
  onChange: (sections: SectionForm[]) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [added, setAdded] = useState("");

  function add() {
    const section = newSection();
    setAdded(section.id);
    onChange([...sections, section]);
  }

  function move(from: number, to: number, button: HTMLElement) {
    const moved = [...sections];
    moved.splice(to, 0, ...moved.splice(from, 1));
    // The section takes its buttons along, and the page follows them. At the
    // end of the way only the one back is left.
    flushSync(() => onChange(moved));
    const next = button.matches(":disabled")
      ? button.parentElement?.querySelector<HTMLElement>("button:enabled")
      : button;
    next?.focus();
  }

  async function remove(
    { id, title, text, points }: SectionForm,
    number: number,
  ) {
    const confirmed =
      ![title, text, points].some((words) => words.trim()) ||
      (await confirmAction({
        title: c.removeTitle(number),
        message: c.removeText,
        confirmLabel: c.removeConfirm,
        cancelLabel: c.cancel,
      }));
    if (confirmed) onChange(sections.filter((section) => section.id !== id));
  }

  return (
    <Card title={c.title}>
      <CardBody>
        <CardHint>{c.hint}</CardHint>
      </CardBody>
      {sections.map((section, index) => {
        const number = index + 1;
        return (
          <CardSection
            key={section.id}
            title={c.section(number)}
            actions={
              <>
                <IconButton
                  icon={ArrowUp}
                  label={c.up(number)}
                  disabled={index === 0}
                  onClick={(event) =>
                    move(index, index - 1, event.currentTarget)
                  }
                />
                <IconButton
                  icon={ArrowDown}
                  label={c.down(number)}
                  disabled={number === sections.length}
                  onClick={(event) =>
                    move(index, index + 1, event.currentTarget)
                  }
                />
                <IconButton
                  icon={Trash2}
                  label={c.remove(number)}
                  disabled={sections.length === 1}
                  onClick={() => void remove(section, number)}
                />
              </>
            }
          >
            <CardBody>
              <Section
                written={written}
                section={section}
                isNew={section.id === added}
                onChange={(change) =>
                  onChange(
                    sections.map((other) =>
                      other === section ? { ...section, ...change } : other,
                    ),
                  )
                }
              />
            </CardBody>
          </CardSection>
        );
      })}
      <CardFooter>
        <Button
          size="small"
          icon={Plus}
          disabled={sections.length >= blogLimits.sections}
          onClick={add}
        >
          {c.add}
        </Button>
      </CardFooter>
    </Card>
  );
}

function Section({
  written,
  section,
  isNew,
  onChange,
}: {
  written: Language;
  section: SectionForm;
  isNew: boolean;
  onChange: (change: Partial<SectionForm>) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Few sections have points, so they are only offered.
  const [points, setPoints] = useState<"offered" | "added" | "there">(
    section.points ? "there" : "offered",
  );
  const words = (key: "title" | "text" | "points", maxLength: number) => ({
    lang: written,
    value: section[key],
    maxLength,
    onChange: (event: { target: { value: string } }) =>
      onChange({ [key]: event.target.value }),
  });
  return (
    <Fields>
      <Field label={c.heading}>
        {(control) => (
          <input
            {...control}
            {...words("title", blogLimits.sectionTitle)}
            autoFocus={isNew}
            autoComplete="off"
          />
        )}
      </Field>
      <Field label={c.text}>
        {(control) => (
          <textarea
            {...control}
            {...words("text", blogLimits.sectionText)}
            rows={6}
          />
        )}
      </Field>
      {points === "offered" ? (
        <div>
          <TextButton icon={ListPlus} onClick={() => setPoints("added")}>
            {c.addPoints}
          </TextButton>
        </div>
      ) : (
        <Field label={c.points} hint={c.pointsHint} optional>
          {(control) => (
            <textarea
              {...control}
              {...words("points", blogLimits.sectionPoints)}
              autoFocus={points === "added"}
              rows={3}
            />
          )}
        </Field>
      )}
    </Fields>
  );
}
