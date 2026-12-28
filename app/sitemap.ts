import type { MetadataRoute } from "next";
import { BLUEDECK_SITE_URL } from "./lib/site";
import { blogHref } from "./lib/blog";
import { blogAddresses } from "./lib/blogPagesServer";

export const dynamic = "force-dynamic";

const publicRoutes = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/jobs", changeFrequency: "daily", priority: 0.95 },
  { path: "/find-crew", changeFrequency: "daily", priority: 0.9 },
  { path: "/yacht-os", changeFrequency: "monthly", priority: 0.9 },
  { path: "/trust", changeFrequency: "yearly", priority: 0.6 },
  { path: "/about", changeFrequency: "yearly", priority: 0.6 },
  { path: "/support", changeFrequency: "yearly", priority: 0.55 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
  { path: "/account-deletion", changeFrequency: "yearly", priority: 0.3 },
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await blogAddresses();
  return [...publicRoutes.map((route) => ({
    url: `${BLUEDECK_SITE_URL}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  })), {
    url: `${BLUEDECK_SITE_URL}/blog`,
    changeFrequency: "weekly",
    priority: 0.75,
  }, ...articles.map(({ slug, changedAt }) => ({
    url: `${BLUEDECK_SITE_URL}${blogHref(slug)}`,
    lastModified: changedAt,
    changeFrequency: "monthly" as const,
    priority: 0.65,
  }))];
}
