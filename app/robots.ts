import type { MetadataRoute } from "next";
import { memberPages } from "./lib/memberPages";
import { BLUEDECK_SITE_URL } from "./lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/about",
          "/account-deletion",
          "/find-crew",
          "/jobs",
          "/support",
          "/trust",
          "/privacy",
          "/terms",
          "/yacht-os",
        ],
        disallow: [
          "/api/",
          "/account-deleted",
          "/auth/",
          "/invitations/",
          "/offline",
          ...memberPages,
        ],
      },
    ],
    host: BLUEDECK_SITE_URL,
    sitemap: `${BLUEDECK_SITE_URL}/sitemap.xml`,
  };
}
