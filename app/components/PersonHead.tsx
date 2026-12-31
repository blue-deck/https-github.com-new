import type { ReactNode } from "react";
import { Card, CardBody } from "./ui/Card";
import styles from "./PersonHead.module.css";

/**
 * Who a page is about, at its top. `photo` is one element, such as a button
 * with the photo in it.
 */
export function PersonHead({
  photo,
  name,
  detail,
  facts,
  actions,
}: {
  photo: ReactNode;
  name: string;
  detail?: string;
  /** What there is to say in a few words. */
  facts: string[];
  actions?: ReactNode;
}) {
  return (
    <Card>
      <CardBody>
        <div className={styles.head}>
          <div className={styles.names}>
            <div className={styles.photo}>{photo}</div>
            <div>
              <h1>{name}</h1>
              {detail ? <p>{detail}</p> : null}
            </div>
          </div>
          {facts.length ? (
            <ul className={styles.facts}>
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : null}
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </div>
      </CardBody>
    </Card>
  );
}
