import type { MetadataRoute } from "next";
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
          "/admin/",
          "/auth/",
          "/crew",
          "/dashboard",
          "/hiring",
          "/invitations/",
          "/messages",
          "/my-blue",
          "/offline",
          "/portal",
          "/profile",
          "/settings",
          "/yachts",
        ],
      },
    ],
    host: BLUEDECK_SITE_URL,
    sitemap: `${BLUEDECK_SITE_URL}/sitemap.xml`,
  };
}
