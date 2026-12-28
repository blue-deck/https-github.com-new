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
 * How one page follows another; app/globals.css says what it looks like. It
 * goes around everything a page shows, never into a layout: a layout stays
 * when the page changes.
 */
export function PageMotion({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={motion} exit={motion} default="none">
      {children}
    </ViewTransition>
  );
}
