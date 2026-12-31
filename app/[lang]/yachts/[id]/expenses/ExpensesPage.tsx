"use client";

import {
  Anchor,
  Car,
  Droplets,
  FileDown,
  FileText,
  Plus,
  ReceiptText,
  Sheet,
  ShoppingBasket,
  Users,
  Wifi,
  Wine,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { RecordPhotos } from "../../../../components/RecordPhotos";
import { RecordWindow } from "../../../../components/RecordWindow";
import { Button, TextButton } from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Row,
  Rows,
} from "../../../../components/ui/Card";
import { MonthSteps } from "../../../../components/ui/MonthSteps";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import { Stats } from "../../../../components/ui/Stats";
import { useShowMore } from "../../../../components/ui/useShowMore";
import { formatDay, formatShortDay } from "../../../../lib/dates";
import {
  expenseCategoryLabels,
  paymentLabels,
} from "../../../../lib/expenseTexts";
import { notify } from "../../../../lib/feedback";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import { formatMoney } from "../../../../lib/numbers";
import { useMonth } from "../../../../lib/useMonth";
import {
  totalsByCurrency,
  type Expense,
  type ExpenseCategory,
  type YachtExpenses,
} from "../../../../lib/yachtExpenses";
import { YachtProblem } from "../YachtProblem";
import { ExpenseDialog } from "./ExpenseDialog";

const copy = {
  en: {
    title: "Expenses",
    yacht: "Yacht",
    add: "Add expense",
    spent: "spent",
    emptyTitle: "Every receipt in one place",
    emptyText:
      "Take a photo of the receipt and write down the amount. At the end of the month the owner gets everything as one PDF.",
    noneTitle: "Nothing spent this month",
    crew: "You see what you wrote down yourself. The captain sees everything.",
    day: "Date",
    category: "For",
    paid: "Paid with",
    pdf: "Save the month as a PDF",
    sheet: "For Excel (CSV)",
    preparing: "Preparing…",
    failed: "The file could not be created. Please try again.",
  },
  tr: {
    title: "Masraflar",
    yacht: "Yat",
    add: "Masraf ekle",
    spent: "harcandı",
    emptyTitle: "Bütün fişler tek yerde",
    emptyText:
      "Fişin fotoğrafını çekin, tutarı yazın. Ay sonunda yat sahibine hepsi tek bir PDF olarak gider.",
    noneTitle: "Bu ay henüz masraf yok",
    crew: "Siz kendi yazdıklarınızı görürsünüz, kaptan hepsini görür.",
    day: "Tarih",
    category: "Ne için",
    paid: "Ödeme",
    pdf: "Ayı PDF olarak kaydet",
    sheet: "Excel için (CSV)",
    preparing: "Hazırlanıyor…",
    failed: "Dosya oluşturulamadı. Lütfen yeniden deneyin.",
  },
} as const;

const icons: Record<ExpenseCategory, LucideIcon> = {
  fuel: Droplets,
  provisions: ShoppingBasket,
  marina: Anchor,
  maintenance: Wrench,
  crew: Users,
  guests: Wine,
  agent: FileText,
  transport: Car,
  communication: Wifi,
  other: ReceiptText,
};

type OpenWindow = "add" | { id: string; editing?: boolean };

/** What was spent for a yacht, month by month. */
export function ExpensesPage() {
  const yachtId = String(useParams()?.id || "");
  const { month, current, show } = useMonth(`/yachts/${yachtId}/expenses`);
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<YachtExpenses>(
    `/api/yachts/${yachtId}/expenses?month=${month}`,
  );
  const [window, setWindow] = useState<OpenWindow | null>(null);
  const renew = () => refreshMemberData(`/api/yachts/${yachtId}`);
  const close = () => setWindow(null);
  const first = data?.firstMonth ?? null;
  const addButton = (
    <Button tone="primary" icon={Plus} onClick={() => setWindow("add")}>
      {c.add}
    </Button>
  );

  if (error && !data) {
    return (
      <Page width="narrow">
        <YachtProblem error={error} onRetry={() => void reload()} />
      </Page>
    );
  }
  const isEmpty = data && !first;
  const { id: openId = "", editing = false } = Object(window) as {
    id?: string;
    editing?: boolean;
  };
  const opened = data?.expenses.find(({ id }) => id === openId);
  const saved = (day: string) => {
    show(day.slice(0, 7));
    renew();
  };

  return (
    <Page width="narrow" busy={!data}>
      <PageHeader
        title={c.title}
        back={{
          href: `/yachts/${yachtId}`,
          label: data?.yacht.name || c.yacht,
        }}
        actions={data && !isEmpty ? addButton : null}
      />
      {isEmpty ? (
        <EmptyState icon={ReceiptText} title={c.emptyTitle} action={addButton}>
          {c.emptyText}
        </EmptyState>
      ) : (
        <Stack>
          <Card>
            <CardBody>
              <MonthSteps
                month={month}
                first={data ? first : month}
                last={current}
                onChange={show}
              />
              {data?.expenses.length ? (
                <Stats
                  items={totalsByCurrency(data.expenses).map(
                    ({ currency, amount }) => ({
                      label: `${currency} ${c.spent}`,
                      value: formatMoney(amount, currency, language),
                    }),
                  )}
                />
              ) : null}
            </CardBody>
          </Card>
          {!data ? (
            <Loading />
          ) : data.expenses.length ? (
            <List data={data} onOpen={(id) => setWindow({ id })} />
          ) : (
            <EmptyState icon={ReceiptText} title={c.noneTitle} />
          )}
          {data && !data.isCaptain ? <CardHint>{c.crew}</CardHint> : null}
        </Stack>
      )}
      {data && (window === "add" || (opened && editing)) ? (
        <ExpenseDialog
          data={data}
          expense={opened}
          onClose={close}
          onSaved={saved}
        />
      ) : null}
      {data && opened && !editing ? (
        <RecordWindow
          title={formatMoney(opened.amount, opened.currency, language)}
          description={opened.supplier}
          facts={[
            { label: c.day, value: formatDay(opened.day, language) },
            {
              label: c.category,
              value: expenseCategoryLabels[opened.category][language],
            },
            {
              label: c.paid,
              value:
                opened.paidWith && paymentLabels[opened.paidWith][language],
            },
          ]}
          text={opened.details}
          writer={opened}
          onEdit={() => setWindow({ id: opened.id, editing: true })}
          onClose={close}
        >
          <RecordPhotos
            yachtId={yachtId}
            owner={{ kind: "expense", id: opened.id }}
            photos={opened.photos}
            inWindow
            onChanged={renew}
          />
        </RecordWindow>
      ) : null}
    </Page>
  );
}

function List({
  data,
  onOpen,
}: {
  data: YachtExpenses;
  onOpen: (id: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { shown, more } = useShowMore<Expense>(data.expenses);
  const [preparing, setPreparing] = useState(false);

  async function save(kind: "pdf" | "sheet") {
    setPreparing(true);
    try {
      const files = await import("../../../../lib/expenseFiles");
      await (kind === "pdf"
        ? files.downloadExpensesPdf(data, language)
        : files.downloadExpensesSheet(data, language));
    } catch (error) {
      if (!offerReload(error)) notify.error(c.failed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <Card>
      <Rows>
        {shown.map((expense) => (
          <Row
            key={expense.id}
            icon={icons[expense.category]}
            photo={expense.photos[0]?.link}
            title={
              expense.supplier ||
              expenseCategoryLabels[expense.category][language]
            }
            detail={[
              formatShortDay(expense.day, language),
              expense.supplier
                ? expenseCategoryLabels[expense.category][language]
                : "",
              expense.paidWith && paymentLabels[expense.paidWith][language],
              data.isCaptain ? expense.createdBy : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            trailing={
              <strong>
                {formatMoney(expense.amount, expense.currency, language)}
              </strong>
            }
            onClick={() => onOpen(expense.id)}
          />
        ))}
      </Rows>
      <CardFooter>
        {more}
        <ActionRow>
          <TextButton
            icon={FileDown}
            disabled={preparing}
            onClick={() => void save("pdf")}
          >
            {preparing ? c.preparing : c.pdf}
          </TextButton>
          <TextButton
            icon={Sheet}
            disabled={preparing}
            onClick={() => void save("sheet")}
          >
            {c.sheet}
          </TextButton>
        </ActionRow>
      </CardFooter>
    </Card>
  );
}
