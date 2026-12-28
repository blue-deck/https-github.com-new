import { ViewTransition, type ReactNode } from "react";

/** For `transitionTypes` of a link that leads one step deeper. */
export const deeper = ["deeper"];
/** For a link back to where somebody came from. */
export const back = ["back"];

const motion = {
  deeper: "page-deeper",
  back: "page-back",
  default: "page-change",
};

/**
 * A page that waits for what the server brings, and the one that takes its
 * place. They look like one page: only the first comes in, only the second
 * leaves.
 */
export type PageStep = "waiting" | "ready";

/**
 * How one page follows another; app/pageMotion.css says what it looks like.
 * It goes around everything a page shows, never into a layout: a layout stays
 * when the page changes.
 */
export function PageMotion({
  children,
  step,
}: {
  children: ReactNode;
  step?: PageStep;
}) {
  return (
    <ViewTransition
      enter={step === "ready" ? "none" : motion}
      exit={step === "waiting" ? "none" : motion}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
