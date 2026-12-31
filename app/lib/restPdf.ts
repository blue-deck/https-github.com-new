import { localDay } from "./checklists";
import { formatMoment, formatMonth } from "./dates";
import type { Language } from "./languages";
import type { PdfPart } from "./pdfLayout";
import {
  recordColors as colors,
  recordStyles as styles,
  saveRecordPdf,
} from "./recordPdf";
import {
  daysOfMonth,
  halfHours,
  restOf,
  restOfWeek,
  restStanding,
  type RestMonth,
  type YachtRest,
} from "./restHours";
import { recordWords, restHoursText, ruleTexts } from "./restTexts";
import { positionLabel } from "./yachtLabels";

/** A month of one person, to be signed by both sides and kept. */
export async function downloadRestPdf(
  { yacht, month }: YachtRest,
  { name, position, days, agreement }: RestMonth,
  language: Language,
) {
  const { en: english } = recordWords;
  const t = recordWords[language];
  /** With the English word where another language is spoken on board. */
  const both = (name: "crew" | "captain" | "confirmed" | "signature") =>
    t === english ? t[name] : `${t[name]} / ${english[name]}`;
  const today = localDay();
  const { known, broken } = restStanding(days, month, today);
  await saveRecordPdf({
    kind: `${t.kind} · ${yacht.name}`,
    name,
    about: [
      positionLabel(position, language),
      formatMonth(month, language),
      t === english ? "" : english.kind,
    ]
      .filter(Boolean)
      .join(" · "),
    file: `${yacht.name} ${name} ${t.file} ${month}`,
    language,
    blocks: (tools) => {
      const { beside, space, stack, strip, text } = tools;
      const line = (cells: readonly PdfPart[]) =>
        beside(
          [0.45, 5.4, 1.15, 1.25, 3].map((share, index) => ({
            share,
            part: cells[index],
          })),
          9,
        );
      const label = (words: string) => text(words, styles.label);
      const heads = (["day", "hours", "rest", "week", "notes"] as const).map(
        (name) =>
          stack(
            label(t[name]),
            text(t === english ? "" : english[name], styles.footer),
          ),
      );
      const signature = (who: string, agreed: string | null, by: string) =>
        stack(
          text(who, styles.strong),
          // Both lines to sign on stand at the same height.
          text(by || "\u00a0", styles.text),
          text(
            agreed
              ? `${both("confirmed")}: ${formatMoment(agreed, language)}`
              : "\u00a0",
            styles.small,
          ),
          space(20),
          tools.ruled(colors.muted, 4, label(both("signature"))),
        );
      return [
        {
          gap: 0,
          leads: true,
          part: line(heads),
        },
        ...daysOfMonth(month).map((day, index) => {
          const work = known.get(day);
          const week = restOfWeek(known, day);
          const problems = (broken.get(day) || []).map(
            (rule) => ruleTexts[rule][language],
          );
          const note = days.find((entry) => entry.day === day)?.note || "";
          return {
            gap: index ? 0.6 : 4,
            part: line([
              text(String(Number(day.slice(8))), styles.small),
              stack(
                space(1),
                strip(work || "0".repeat(halfHours), 2, 8.5, {
                  filled: colors.accent,
                  line: work ? "#b9c8d5" : "#e3eaf0",
                }),
              ),
              text(
                work ? restHoursText(restOf(work), language) : "–",
                styles.small,
              ),
              text(
                week === null ? "–" : restHoursText(week, language),
                styles.small,
              ),
              stack(
                text(note, styles.small),
                text(problems.join("; "), styles.alarm),
              ),
            ]),
          };
        }),
        {
          gap: 16,
          part: beside(
            [
              {
                share: 1,
                part: signature(
                  both("crew"),
                  agreement?.confirmedAt || null,
                  name,
                ),
              },
              {
                share: 1,
                part: signature(
                  both("captain"),
                  agreement?.approvedAt || null,
                  agreement?.approvedBy || "",
                ),
              },
            ],
            40,
          ),
        },
        {
          gap: 12,
          part: stack(
            text(t.rules, styles.footer),
            space(3),
            text(t === english ? "" : english.rules, styles.footer),
          ),
        },
      ];
    },
  });
}
