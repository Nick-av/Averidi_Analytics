import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

const privatePaths = [
  "/admin",
  "/api",
  "/account",
  "/orders",
  "/checkout",
  "/payment",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/api/insights/images/"], disallow: privatePaths },
      { userAgent: "OAI-SearchBot", allow: ["/", "/api/insights/images/"], disallow: privatePaths },
      { userAgent: "PerplexityBot", allow: ["/", "/api/insights/images/"], disallow: privatePaths },
    ],
    sitemap: BRAND.siteUrl + "/sitemap.xml",
    host: BRAND.siteUrl,
  };
}
