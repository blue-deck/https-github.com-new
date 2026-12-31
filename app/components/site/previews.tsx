"use client";

import { Check, FileText, Mail, TriangleAlert } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { yachtModules } from "../../[lang]/yachts/[id]/modules";
import { useLanguage } from "../LanguageProvider";
import { initialsOf, Pill, Row, Rows } from "../ui/Card";
import { Progress } from "../ui/State";
import styles from "./previews.module.css";

// Small pictures of BlueDeck for those who do not know it yet, drawn with the
// parts of the real pages. When a page changes, so does its picture here.

const copy = {
  en: {
    checklist: {
      picture:
        "A checklist in BlueDeck: two of three tasks are done, with a photo from before and one from after",
      title: "Exterior morning washdown",
      about: "Deck · Every day",
      done: "2 of 3 done",
      tasks: [
        "Teak rinsed and squeegeed",
        "Stainless wiped and checked",
        "Glass and rails cleaned",
      ],
      before: "Before",
      after: "After",
    },
    yacht: {
      picture:
        "The page of a yacht in BlueDeck: defects, maintenance, checklists, logbook, inventory, expenses, hours of rest, crew and documents, each with what waits there",
      about: "Motor yacht · 🇲🇹 Malta",
      parts: {
        work: ["3 open", "danger"],
        maintenance: ["1 soon", "warning"],
        checklists: ["3 open"],
        logbook: ["412 nm this month"],
        inventory: ["2 to buy", "warning"],
        expenses: ["July"],
        rest: ["All in order"],
        crew: ["6 people"],
        documents: ["12 documents"],
      },
    },
    crew: {
      picture:
        "The crew of a yacht: three people with their positions, one of them with papers that expire soon, and an invitation",
      title: "On board",
      people: ["Chief Stewardess", "Bosun", "Chef"],
      soon: "Papers expire soon",
      invited: "Deckhand · Invitation sent",
    },
    documents: {
      picture:
        "The documents of a yacht: one has expired, one expires soon and one is valid",
      title: "Documents",
      names: [
        ["Radio licence", "Licences and certificates"],
        ["Hull insurance", "Insurance"],
        ["Certificate of registry", "Yacht papers · Crew can see it"],
      ],
      states: ["Expired", "3 weeks left", "Valid"],
    },
    imo: "The IMO crew list of a yacht, filled in with the names, ranks and nationalities of its crew",
  },
  tr: {
    checklist: {
      picture:
        "BlueDeck’te bir kontrol listesi: üç görevin ikisi tamam, öncesi ve sonrası fotoğraflarıyla",
      title: "Sabah dış güverte yıkaması",
      about: "Güverte · Her gün",
      done: "3 görevden 2’si tamam",
      tasks: [
        "Tik güverte durulandı ve suyu çekildi",
        "Paslanmaz yüzeyler silindi ve kontrol edildi",
        "Camlar ve korkuluklar temizlendi",
      ],
      before: "Öncesi",
      after: "Sonrası",
    },
    yacht: {
      picture:
        "BlueDeck’te bir yatın sayfası: arızalar, bakım, kontrol listeleri, seyir defteri, envanter, masraflar, dinlenme saatleri, mürettebat ve belgeler; her birinde bekleyen iş",
      about: "Motor yat · 🇲🇹 Malta",
      parts: {
        work: ["3 açık", "danger"],
        maintenance: ["1 yaklaştı", "warning"],
        checklists: ["3 açık"],
        logbook: ["Bu ay 412 mil"],
        inventory: ["2 alınacak", "warning"],
        expenses: ["Temmuz"],
        rest: ["Kurallara uygun"],
        crew: ["6 kişi"],
        documents: ["12 belge"],
      },
    },
    crew: {
      picture:
        "Bir yatın ekibi: pozisyonlarıyla üç kişi, birinin belgesi yakında doluyor, bir de davet",
      title: "Yattakiler",
      people: ["Baş Hostes", "Lostromo", "Şef"],
      soon: "Belgesi yakında doluyor",
      invited: "Gemici · Davet gönderildi",
    },
    documents: {
      picture:
        "Bir yatın belgeleri: birinin süresi doldu, biri yakında doluyor, biri geçerli",
      title: "Belgeler",
      names: [
        ["Telsiz ruhsatı", "Ruhsat ve sertifika"],
        ["Tekne sigortası", "Sigorta"],
        ["Bayrak tasdiknamesi", "Yat evrakı · Ekip görüyor"],
      ],
      states: ["Süresi doldu", "3 hafta kaldı", "Geçerli"],
    },
    imo: "Bir yatın IMO mürettebat listesi; ekibin adları, görevleri ve uyruklarıyla dolu",
  },
};

const people = ["Elif Kaya", "Can Aydın", "Marco Rossi"];

/** A picture: nothing to press, and one sentence for those who cannot see it. */
export function Preview({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div role="img" aria-label={label} className={styles.preview}>
      {children}
    </div>
  );
}

export function Head({ title, about }: { title: string; about?: string }) {
  return (
    <div className={styles.head}>
      <strong>{title}</strong>
      {about ? <span>{about}</span> : null}
    </div>
  );
}

/** What a checklist on board looks like. */
export function ChecklistPreview() {
  const c = copy[useLanguage().language].checklist;
  const photos = [
    { file: "teak-before-v2", name: c.before },
    { file: "teak-after-v1", name: c.after },
  ];
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <div className={styles.progress}>
        <span>{c.done}</span>
        <Progress done={2} total={3} label={c.done} />
      </div>
      <ul className={styles.tasks}>
        {c.tasks.map((task, index) => (
          <li key={task} data-done={index < 2 || undefined}>
            <span>
              <Check aria-hidden />
            </span>
            {task}
          </li>
        ))}
      </ul>
      <div className={styles.photos}>
        {photos.map(({ file, name }) => (
          <span key={file}>
            <Image
              src={`/media/${file}.webp`}
              alt=""
              width={600}
              height={400}
              sizes="220px"
            />
            {name}
          </span>
        ))}
      </div>
    </Preview>
  );
}

/** What the page of a yacht looks like; `first` where a page begins with it. */
export function YachtPreview({ first = false }: { first?: boolean }) {
  const { language } = useLanguage();
  const c = copy[language].yacht;
  return (
    <Preview label={c.picture}>
      <Image
        className={styles.yacht}
        src="/media/bluedeck-yacht-hero-v2.webp"
        alt=""
        width={1672}
        height={941}
        sizes="(max-width: 520px) 100vw, 460px"
        preload={first}
      />
      <Head title="M/Y Aurora" about={c.about} />
      <ul className={styles.tiles}>
        {(Object.keys(c.parts) as (keyof typeof c.parts)[]).map((name) => {
          const { icon: Icon, [language]: title } = yachtModules[name];
          const [state, tone] = c.parts[name];
          return (
            <li key={name}>
              <Icon />
              <strong>{title}</strong>
              <span data-tone={tone}>{state}</span>
            </li>
          );
        })}
      </ul>
    </Preview>
  );
}

/** What the crew of a yacht looks like. */
export function CrewPreview() {
  const c = copy[useLanguage().language].crew;
  return (
    <Preview label={c.picture}>
      <Head title={c.title} />
      <Rows>
        {people.map((name, index) => (
          <Row
            key={name}
            initials={initialsOf(name)}
            title={name}
            detail={c.people[index]}
            trailing={index === 1 ? <Pill tone="warning">{c.soon}</Pill> : null}
          />
        ))}
        <Row icon={Mail} tone="neutral" title="7C41B9E2" detail={c.invited} />
      </Rows>
    </Preview>
  );
}

/** What the documents of a yacht look like. */
export function DocumentsPreview() {
  const c = copy[useLanguage().language].documents;
  const tones = ["danger", "warning", "neutral"] as const;
  return (
    <Preview label={c.picture}>
      <Head title={c.title} />
      <Rows>
        {c.names.map(([title, detail], index) => (
          <Row
            key={title}
            icon={FileText}
            tone={index < 2 ? tones[index] : undefined}
            title={title}
            detail={detail}
            trailing={
              <Pill
                tone={tones[index]}
                icon={index === 0 ? TriangleAlert : undefined}
              >
                {c.states[index]}
              </Pill>
            }
          />
        ))}
      </Rows>
    </Preview>
  );
}

/** What the IMO crew list looks like. The form itself is always English. */
export function CrewListPreview() {
  const { imo } = copy[useLanguage().language];
  const crew = [
    ["Kaan Demir", "Master", "Turkey"],
    ["Elif Kaya", "Chief Stewardess", "Turkey"],
    ["Can Aydın", "Bosun", "Turkey"],
    ["Marco Rossi", "Chef", "Italy"],
  ];
  return (
    <Preview label={imo}>
      <div className={styles.form}>
        <div>
          <strong>CREW LIST</strong>
          <span>IMO FAL Form 5</span>
        </div>
        <dl>
          <div>
            <dt>1.1 Name of ship</dt>
            <dd>M/Y Aurora</dd>
          </div>
          <div>
            <dt>4. Flag State of ship</dt>
            <dd>Malta</dd>
          </div>
        </dl>
        <table>
          <thead>
            <tr>
              <th>6. No.</th>
              <th>7. Full name</th>
              <th>8. Rank or rating</th>
              <th>9. Nationality</th>
            </tr>
          </thead>
          <tbody>
            {crew.map((person, index) => (
              <tr key={person[0]}>
                <td>{index + 1}</td>
                {person.map((value, column) => (
                  <td key={column}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Preview>
  );
}
