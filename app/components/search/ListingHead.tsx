import type { ReactNode } from "react";
import { Card, CardBody } from "../ui/Card";
import styles from "./ListingHead.module.css";

export type ShortFact = { label: string; tone?: "success" | "warning" };

/** What a card of a list says in a few words. The page behind it repeats it. */
export function ShortFacts({ facts }: { facts: ShortFact[] }) {
  return facts.length ? (
    <ul className={styles.facts}>
      {facts.map(({ label, tone }) => (
        <li key={label} data-tone={tone}>
          {label}
        </li>
      ))}
    </ul>
  ) : null;
}

/**
 * The top of the page behind such a card: the same again, only larger. `photo`
 * is one element, such as a button with the photo in it.
 */
export function ListingHead({
  photo,
  title,
  detail,
  facts,
  actions,
  children,
}: {
  photo?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  facts: ShortFact[];
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardBody>
        <div className={styles.head}>
          <div className={styles.names}>
            {photo ? <div className={styles.photo}>{photo}</div> : null}
            <div>
              <h1>{title}</h1>
              {detail ? <p>{detail}</p> : null}
            </div>
          </div>
          <ShortFacts facts={facts} />
          {children}
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </div>
      </CardBody>
    </Card>
  );
}
