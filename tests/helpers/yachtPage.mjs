import { buttons, drawing, links, readable, signedIn } from "./drawing.mjs";
import { loadModule } from "./loadModule.mjs";

export const folder = "app/[lang]/yachts/[id]";

/**
 * Draws one of the pages below a yacht for its captain, on the last day of
 * 2026. `answers` are what BlueDeck's own addresses have answered.
 */
export function page(
  name,
  answers,
  { language = "tr", path = "", params = {}, props, part } = {},
) {
  const address = `/yachts/Y1${path}`;
  const { draw } = drawing({
    language,
    address,
    account: signedIn("captain"),
    answers,
    mocks: {
      "next/navigation": {
        useParams: () => ({ id: "Y1", workId: "W1", ...params }),
        useRouter: () => ({}),
        usePathname: () => address,
        useSearchParams: () =>
          new URL(address, "https://bluedeck.local").searchParams,
      },
      "app/lib/checklists.ts": {
        ...loadModule("app/lib/checklists.ts"),
        localDay: () => "2026-12-31",
      },
      "app/components/safety/MessageButton.tsx": {
        MessageButton: ({ children }) => children,
      },
    },
  });
  const html = draw(`${folder}/${name}.tsx`, part || name.split("/").at(-1), {
    ...props,
  });
  return {
    html,
    text: readable(html),
    links: links(html),
    places: links(html).map(([, href]) => href),
    actions: buttons(html),
  };
}
