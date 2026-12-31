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
          "/support",
          "/trust",
          "/privacy",
          "/terms",
          "/features",
        ],
        disallow: [
          "/api/",
          "/account-deleted",
          "/auth/",
          "/invitations/",
          ...memberPages,
        ],
      },
    ],
    host: BLUEDECK_SITE_URL,
    sitemap: `${BLUEDECK_SITE_URL}/sitemap.xml`,
  };
}
