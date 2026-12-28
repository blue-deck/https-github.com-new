import type { ComponentProps } from "react";
import { Page } from "./Page";
import { Loading } from "./State";

/** Stands in for a page that does not know its whole address yet. */
export function WaitingPage({
  width,
}: Pick<ComponentProps<typeof Page>, "width">) {
  return (
    <Page width={width} busy>
      <Loading />
    </Page>
  );
}
