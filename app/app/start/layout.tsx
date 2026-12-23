import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Find the Right Analytics Services",
  description: "Use the Averidi service finder to match your business needs and available data to specific Averidi services.",
  alternates: { canonical: BRAND.siteUrl + "/start" },
  openGraph: {
    title: "Find the Right Analytics Services",
    description: "Match your business needs and available data to specific Averidi services.",
    url: BRAND.siteUrl + "/start",
    type: "website",
    siteName: BRAND.name,
    images: [{ url: BRAND.socialImagePath }],
  },
  twitter: { card: "summary_large_image", title: "Find the Right Analytics Services", description: "Match your business needs and available data to specific Averidi services.", images: [BRAND.socialImagePath] },
};

export default function StartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
