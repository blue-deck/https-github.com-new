import type { ReactNode } from "react";
import styles from "./ui.module.css";

/** A few numbers that sum up what is below them. */
export function Stats({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: ReactNode } | null>;
}) {
  const shown = items.filter((item) => item !== null);
  return (
    <dl className={styles.stats} data-count={shown.length}>
      {shown.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
