"use client";

import {
  Anchor,
  Cog,
  Compass,
  Droplets,
  Flame,
  Fuel,
  LifeBuoy,
  Package,
  ReceiptText,
  ShoppingBasket,
  Snowflake,
  TriangleAlert,
  Wrench,
  Zap,
} from "lucide-react";
import { RestBar } from "../../[lang]/yachts/[id]/rest/RestBar";
import { formatMoney } from "../../lib/numbers";
import { useLanguage } from "../LanguageProvider";
import { Pill, Row, Rows } from "../ui/Card";
import { Head, Preview } from "./previews";
import styles from "./previews.module.css";

// The daily work of a yacht, drawn like the pictures in previews.tsx.

const copy = {
  en: {
    work: {
      picture:
        "The defects and work of a yacht: one is urgent, one is being done and one waits for a part",
      title: "Defects and work",
      about: "3 open",
      rows: [
        ["Port bilge pump does not start", "Engine room · Can Aydın"],
        ["Passerelle remote is weak", "Aft deck · Elif Kaya"],
        ["Galley fridge door seal", "Galley · Waiting for the part"],
      ],
      states: ["Urgent", "In progress", "Waiting"],
    },
    maintenance: {
      picture:
        "The maintenance of a yacht: an oil change is late, a filter is due in 18 hours and the life raft in two months",
      title: "Maintenance",
      about: "Next up",
      rows: [
        ["Engine oil and filter", "Main engine, port · 1,268 h"],
        ["Fuel filters", "Generator · in 18 hours"],
        ["Life raft service", "Safety · in 2 months"],
      ],
      states: ["Late", "Soon", "Planned"],
    },
    stock: {
      picture:
        "The inventory of a yacht: two things are on the shopping list and the flares expire soon",
      title: "Inventory",
      about: "2 to buy",
      rows: [
        ["Impeller, main engine", "Engine room · 1 left of 2"],
        ["Mineral water", "Bilge store · 3 packs left of 10"],
        ["Hand flares", "Bridge · 6 on board"],
      ],
      states: ["To buy", "To buy", "Use by 14 Mar"],
    },
    log: {
      picture:
        "The logbook of a yacht: a voyage from Bodrum to Göcek, a fuel delivery and a fire drill",
      title: "Logbook",
      about: "July",
      rows: [
        ["Bodrum – Göcek", "18 Jul, 07:40 – 16:20 · NW 4 · sea 3"],
        ["Fuel taken on", "17 Jul · 4,200 litres"],
        ["Fire drill", "15 Jul · 6 people took part"],
      ],
      states: ["92 nm", "", ""],
    },
    expenses: {
      picture:
        "The expenses of a yacht in one month: provisions, engine parts and a berth, with their sum",
      title: "Expenses",
      about: "July",
      rows: [
        ["Provisions", "18 Jul · with receipt"],
        ["Fuel filters", "16 Jul · with receipt"],
        ["Berth, two nights", "15 Jul · with receipt"],
      ],
      sum: "Together",
    },
    rest: {
      picture:
        "The hours of rest of one person: on two days the rules are kept, on one there was too little rest",
      title: "Hours of rest",
      about: "Can Aydın · July",
      days: ["Thu 16", "Fri 17", "Sat 18"],
      rested: ["14 h", "9 h", "13 h"],
      broken: "Less than 10 hours of rest",
    },
  },
  tr: {
    work: {
      picture:
        "Bir yatın arızaları ve işleri: biri acil, biri yapılıyor, biri parça bekliyor",
      title: "Arızalar ve işler",
      about: "3 açık",
      rows: [
        ["İskele sintine pompası çalışmıyor", "Makine dairesi · Can Aydın"],
        ["Pasarella kumandası zayıf", "Kıç güverte · Elif Kaya"],
        ["Kuzine buzdolabı contası", "Kuzine · Parça bekleniyor"],
      ],
      states: ["Acil", "Yapılıyor", "Bekliyor"],
    },
    maintenance: {
      picture:
        "Bir yatın bakımları: yağ değişimi gecikti, filtreye 18 saat, can salına iki ay var",
      title: "Bakım",
      about: "Sıradakiler",
      rows: [
        ["Motor yağı ve filtresi", "Ana makine, iskele · 1.268 sa"],
        ["Yakıt filtreleri", "Jeneratör · 18 saat sonra"],
        ["Can salı servisi", "Güvenlik · 2 ay sonra"],
      ],
      states: ["Gecikti", "Yaklaştı", "Planlı"],
    },
    stock: {
      picture:
        "Bir yatın envanteri: iki kalem alışveriş listesinde, işaret fişeklerinin süresi yakında doluyor",
      title: "Envanter",
      about: "2 alınacak",
      rows: [
        ["İmpeller, ana makine", "Makine dairesi · 1 var, en az 2"],
        ["Maden suyu", "Sintine deposu · 3 paket var, en az 10"],
        ["El maytabı", "Köprüüstü · 6 adet"],
      ],
      states: ["Alınacak", "Alınacak", "Son gün 14 Mar"],
    },
    log: {
      picture:
        "Bir yatın seyir defteri: Bodrum’dan Göcek’e bir seyir, yakıt ikmali ve yangın tatbikatı",
      title: "Seyir defteri",
      about: "Temmuz",
      rows: [
        ["Bodrum – Göcek", "18 Tem, 07.40 – 16.20 · KB 4 · deniz 3"],
        ["Yakıt alındı", "17 Tem · 4.200 litre"],
        ["Yangın tatbikatı", "15 Tem · 6 kişi katıldı"],
      ],
      states: ["92 mil", "", ""],
    },
    expenses: {
      picture:
        "Bir yatın bir aylık masrafları: kumanya, makine parçası ve bağlama ücreti, toplamıyla",
      title: "Masraflar",
      about: "Temmuz",
      rows: [
        ["Kumanya", "18 Tem · fişi var"],
        ["Yakıt filtreleri", "16 Tem · fişi var"],
        ["Bağlama, iki gece", "15 Tem · fişi var"],
      ],
      sum: "Toplam",
    },
    rest: {
      picture:
        "Bir kişinin dinlenme saatleri: iki gün kurallara uygun, bir gün dinlenme yetersiz",
      title: "Dinlenme saatleri",
      about: "Can Aydın · Temmuz",
      days: ["16 Per", "17 Cum", "18 Cmt"],
      rested: ["14 sa", "9 sa", "13 sa"],
      broken: "10 saatten az dinlenme",
    },
  },
};

const tones = ["danger", "warning", "neutral"] as const;

export function WorkPreview() {
  const c = copy[useLanguage().language].work;
  const icons = [Droplets, Zap, Snowflake];
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <Rows>
        {c.rows.map(([title, detail], index) => (
          <Row
            key={title}
            icon={icons[index]}
            title={title}
            detail={detail}
            trailing={
              <Pill
                tone={(["danger", "info", "neutral"] as const)[index]}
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

export function MaintenancePreview() {
  const c = copy[useLanguage().language].maintenance;
  const icons = [Cog, Wrench, LifeBuoy];
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <Rows>
        {c.rows.map(([title, detail], index) => (
          <Row
            key={title}
            icon={icons[index]}
            title={title}
            detail={detail}
            trailing={<Pill tone={tones[index]}>{c.states[index]}</Pill>}
          />
        ))}
      </Rows>
    </Preview>
  );
}

export function StockPreview() {
  const c = copy[useLanguage().language].stock;
  const icons = [Package, ShoppingBasket, Flame];
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <Rows>
        {c.rows.map(([title, detail], index) => (
          <Row
            key={title}
            icon={icons[index]}
            title={title}
            detail={detail}
            trailing={
              <Pill tone={index < 2 ? "info" : "warning"}>
                {c.states[index]}
              </Pill>
            }
          />
        ))}
      </Rows>
    </Preview>
  );
}

export function LogPreview() {
  const c = copy[useLanguage().language].log;
  const icons = [Compass, Fuel, LifeBuoy];
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <Rows>
        {c.rows.map(([title, detail], index) => (
          <Row
            key={title}
            icon={icons[index]}
            title={title}
            detail={detail}
            trailing={
              c.states[index] ? <strong>{c.states[index]}</strong> : null
            }
          />
        ))}
      </Rows>
    </Preview>
  );
}

export function ExpensesPreview() {
  const { language } = useLanguage();
  const c = copy[language].expenses;
  const icons = [ShoppingBasket, ReceiptText, Anchor];
  const amounts = [486.4, 212.5, 540];
  const money = (amount: number) => formatMoney(amount, "EUR", language);
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <Rows>
        {c.rows.map(([title, detail], index) => (
          <Row
            key={title}
            icon={icons[index]}
            title={title}
            detail={detail}
            trailing={<strong>{money(amounts[index])}</strong>}
          />
        ))}
      </Rows>
      <div className={styles.sum}>
        <span>{c.sum}</span>
        <strong>{money(amounts.reduce((all, one) => all + one, 0))}</strong>
      </div>
    </Preview>
  );
}

/** Half hours from midnight on, as [from, to[ in hours. */
function worked(...periods: Array<[number, number]>) {
  return Array.from({ length: 48 }, (_, half) =>
    periods.some(([from, to]) => half >= from * 2 && half < to * 2) ? "1" : "0",
  ).join("");
}

export function RestPreview() {
  const c = copy[useLanguage().language].rest;
  const work = [
    worked([7, 12], [14, 19]),
    worked([6, 13], [14, 22]),
    worked([8, 13], [15, 21]),
  ];
  return (
    <Preview label={c.picture}>
      <Head title={c.title} about={c.about} />
      <ul className={styles.days}>
        {c.days.map((day, index) => (
          <li key={day}>
            <strong>{day}</strong>
            <RestBar work={work[index]} />
            <span>{c.rested[index]}</span>
            {index === 1 ? <em>{c.broken}</em> : null}
          </li>
        ))}
      </ul>
    </Preview>
  );
}
