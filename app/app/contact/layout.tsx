import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Contact Us About Business Data & Analytics",
  description: "Discuss a business data or analytics question, custom scope, pre-order consultation, or confidentiality requirement with Averidi.",
  alternates: { canonical: BRAND.siteUrl + "/contact" },
  openGraph: {
    title: "Contact Averidi About Business Data & Analytics",
    description: "Discuss a business data or analytics question, custom scope, pre-order consultation, or confidentiality requirement with Averidi.",
    url: BRAND.siteUrl + "/contact",
    type: "website",
    siteName: BRAND.name,
    images: [{ url: BRAND.socialImagePath }],
  },
  twitter: { card: "summary_large_image", title: "Contact Averidi About Business Data & Analytics", description: "Discuss a business data or analytics question with Averidi.", images: [BRAND.socialImagePath] },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
