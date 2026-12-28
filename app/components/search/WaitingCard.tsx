import styles from "./ListingCard.module.css";

/** Stands where a result is about to appear. */
export function WaitingCard() {
  return (
    <div className={`${styles.card} ${styles.waiting}`}>
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
