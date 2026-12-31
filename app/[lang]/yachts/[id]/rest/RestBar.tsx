import { halfHours, workPeriods } from "../../../../lib/restHours";
import styles from "./rest.module.css";

/** A day from midnight to midnight: what is filled was work. */
export function RestBar({ work }: { work: string | undefined }) {
  return (
    <span className={styles.bar} data-unknown={!work || undefined} aria-hidden>
      {work
        ? workPeriods(work).map(({ from, to }) => (
            <span
              key={from}
              style={{
                left: `${(from / halfHours) * 100}%`,
                width: `${((to - from) / halfHours) * 100}%`,
              }}
            />
          ))
        : null}
    </span>
  );
}
