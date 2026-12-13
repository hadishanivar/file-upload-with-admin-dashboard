import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!siteUrl) return [];
  return [{
    url: siteUrl.toString(),
    changeFrequency: "weekly",
    priority: 1,
  }];
}
