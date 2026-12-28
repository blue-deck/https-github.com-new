"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useLanguage } from "../LanguageProvider";
import { Progress } from "../ui/State";
import styles from "./previews.module.css";

const copy = {
  en: {
    picture:
      "A checklist in Yacht-OS: two of three tasks are done, with a photo from before and one from after",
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
  tr: {
    picture:
      "Yacht-OS’ta bir kontrol listesi: üç görevin ikisi tamam, öncesi ve sonrası fotoğraflarıyla",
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
};

/** What a checklist on board looks like. A picture, nothing to press. */
export function ChecklistPreview() {
  const c = copy[useLanguage().language];
  const photos = [
    { file: "yacht-os-proof-before-v2", name: c.before },
    { file: "yacht-os-proof-after-v1", name: c.after },
  ];
  return (
    <div role="img" aria-label={c.picture} className={styles.preview}>
      <div className={styles.head}>
        <strong>{c.title}</strong>
        <span>{c.about}</span>
      </div>
      <div className={styles.progress}>
        <span>{c.done}</span>
        <Progress done={2} total={3} label={c.done} />
      </div>
      <ul>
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
    </div>
  );
}
