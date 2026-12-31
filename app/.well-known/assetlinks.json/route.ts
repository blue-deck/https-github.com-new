import { androidCertificates, appId } from "../../lib/storeApps";

export const dynamic = "force-static";

/**
 * Tells an Android phone that the app belongs to this site. Without it links
 * open in the browser, and the app shows the address of the page on top.
 */
export function GET() {
  if (!androidCertificates.length) return new Response(null, { status: 404 });
  return Response.json([
    {
      relation: [
        "delegate_permission/common.handle_all_urls",
        "delegate_permission/common.get_login_creds",
      ],
      target: {
        namespace: "android_app",
        package_name: appId,
        sha256_cert_fingerprints: androidCertificates,
      },
    },
  ]);
}
