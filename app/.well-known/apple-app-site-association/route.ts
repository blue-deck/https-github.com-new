import { appId, appleTeamId, appPages } from "../../lib/storeApps";

export const dynamic = "force-static";

/**
 * Tells an iPhone or iPad which links of this site open in the app, and that
 * a password saved for the site also belongs to the app.
 */
export function GET() {
  if (!appleTeamId) return new Response(null, { status: 404 });
  const app = `${appleTeamId}.${appId}`;
  return Response.json({
    applinks: {
      details: [
        {
          appIDs: [app],
          components: appPages.flatMap((page) => [
            { "/": page },
            { "/": `${page}/*` },
          ]),
        },
      ],
    },
    webcredentials: { apps: [app] },
  });
}
