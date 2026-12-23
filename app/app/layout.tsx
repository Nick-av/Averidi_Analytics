import Link from "next/link";
import Image from "next/image";
import Script from "next/script";
import "./globals.css";
import PageView from "@/components/analytics/PageView";
import WebVitals from "@/components/analytics/WebVitals";
import type { Metadata } from "next";
import { BRAND, BRAND_TITLE } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";
import SiteNavigation from "@/components/SiteNavigation";
import AffiliateReferralAssociation from "@/components/affiliate/AffiliateReferralAssociation";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { default: BRAND_TITLE, template: "%s | Averidi" },
  description: BRAND.description,
  metadataBase: new URL(BRAND.siteUrl),
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: BRAND.faviconPath, type: "image/png" },
    ],
    apple: BRAND.appleIconPath,
  },
  openGraph: {
    title: BRAND_TITLE,
    description: BRAND.description,
    url: BRAND.siteUrl,
    type: "website",
    siteName: BRAND.name,
    images: [{ url: BRAND.socialImagePath, width: 1200, height: 630, alt: `${BRAND.name} — ${BRAND.descriptor}` }],
  },
  twitter: {
    card: "summary_large_image",
    title: BRAND_TITLE,
    description: BRAND.description,
    images: [BRAND.socialImagePath],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AffiliateReferralAssociation />
        <PageView />
        <WebVitals />
        <Script
          id="organization-schema"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd({
              "@context": "https://schema.org",
              "@type": "Organization",
              "@id": BRAND.siteUrl + "/#organization",
              name: BRAND.name,
              slogan: BRAND.descriptor,
              url: BRAND.siteUrl,
              email: BRAND.contact.email,
              telephone: BRAND.contact.phone,
              address: {
                "@type": "PostalAddress",
                streetAddress: BRAND.contact.address.streetAddress,
                addressLocality: BRAND.contact.address.addressLocality,
                addressRegion: BRAND.contact.address.addressRegion,
                postalCode: BRAND.contact.address.postalCode,
                addressCountry: BRAND.contact.address.addressCountry,
              },
              logo: {
                "@type": "ImageObject",
                url: BRAND.siteUrl + BRAND.logoPath,
                contentUrl: BRAND.siteUrl + BRAND.logoPath,
                width: 772,
                height: 146,
              },
              description: BRAND.description,
              sameAs: ["https://www.linkedin.com/company/averidi/"],
            }),
          }}
        />
        <Script
          id="website-schema"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd({
              "@context": "https://schema.org",
              "@type": "WebSite",
              "@id": BRAND.siteUrl + "/#website",
              url: BRAND.siteUrl,
              name: BRAND.name,
              description: BRAND.description,
              inLanguage: "en-US",
              publisher: { "@id": BRAND.siteUrl + "/#organization" },
            }),
          }}
        />
        <header className="site-header">
          <div className="nav-shell">
            <Link href="/" className="brand">
              <Image
                src={BRAND.logoPath}
                alt={`${BRAND.name} — ${BRAND.descriptor}`}
                className="site-logo"
                width={772}
                height={146}
              />
            </Link>
            <SiteNavigation />
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="footer-shell">
            <div>
              <Image
                src={BRAND.logoPath}
                alt={`${BRAND.name} — ${BRAND.descriptor}`}
                className="footer-logo"
                width={772}
                height={146}
              />
              <p>{BRAND.description}</p>
              <p>
                <a href={`mailto:${BRAND.contact.email}`}>{BRAND.contact.email}</a><br/>
                <a href={`tel:${BRAND.contact.phone}`}>{BRAND.contact.phoneDisplay}</a><br/>
                {BRAND.contact.address.streetAddress}<br/>
                {BRAND.contact.address.addressLocality}, {BRAND.contact.address.addressRegion} {BRAND.contact.address.postalCode}<br/>
                {BRAND.contact.address.countryName}
              </p>
              <div className="footer-social" aria-label="Averidi social media">
                <a className="footer-social-link" href="https://www.linkedin.com/company/averidi/" target="_blank" rel="noopener noreferrer" aria-label="Averidi on LinkedIn" title="Averidi on LinkedIn">
                  <svg className="footer-social-icon" viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false"><path fill="#0A66C2" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.35V9h3.414v1.561h.049c.476-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z"/></svg>
                </a>
                <span className="footer-social-link footer-social-pending" aria-label="Facebook profile link coming soon" title="Facebook profile link coming soon">
                  <svg className="footer-social-icon" viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#0866FF"/><path fill="#fff" d="M13.5 20v-7h2.35l.35-2.73H13.5V8.53c0-.79.22-1.33 1.36-1.33h1.45V4.76a19.1 19.1 0 0 0-2.11-.11c-2.09 0-3.52 1.27-3.52 3.6v2.02H8.32V13h2.36v7z"/></svg>
                </span>
                <a className="footer-social-link" href="https://x.com/Averidi_" target="_blank" rel="noopener noreferrer" aria-label="Averidi on X" title="Averidi on X">
                  <svg className="footer-social-icon" viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false"><path fill="#000" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.636 7.584H.476l8.6-9.828L0 1.153h7.594l5.243 6.932zm-1.29 19.49h2.039L6.486 3.24H4.298z"/></svg>
                </a>
              </div>
            </div>
            <nav aria-label="Footer navigation" className="footer-nav">
              <div>
                <strong>Explore</strong>
                <Link href="/services">Services</Link>
                <Link href="/services/averidi-analyst">Averidi Analyst</Link>
                <Link href="/portfolio">Example Work</Link>
                <Link href="/insights">Insights</Link>
                <Link href="/start">Start a Project</Link>
              </div>
              <div>
                <strong>Company</strong>
                <Link href="/about">About</Link>
                <Link href="/methodology">Methodology</Link>
                <Link href="/editorial-standards">Editorial Standards</Link>
                <Link href="/contact">Contact</Link>
                <Link href="/affiliate">Affiliate Program</Link>
              </div>
              <div>
                <strong>Customer</strong>
                <Link href="/account">Account</Link>
                <Link href="/support">Support</Link>
                <Link href="/privacy">Privacy</Link>
                <Link href="/terms">Terms</Link>
                <Link href="/commercial-disclosure">Commercial Disclosure</Link>
              </div>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
