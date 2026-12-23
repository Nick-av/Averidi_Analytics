import { BRAND } from "@/lib/brand";

export function organizationSchema(_base?: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": BRAND.siteUrl + "/#organization",
    name: BRAND.name,
    slogan: BRAND.descriptor,
    url: BRAND.siteUrl,
    logo: {
      "@type": "ImageObject",
      url: BRAND.siteUrl + BRAND.faviconPath,
      contentUrl: BRAND.siteUrl + BRAND.faviconPath,
      width: 1254,
      height: 1254,
    },
    description: BRAND.description,
  };
}
