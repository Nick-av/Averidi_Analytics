export const BRAND = {
  name: "Averidi",
  descriptor: "Business Data & Analytics",
  siteUrl: "https://www.averidi.com",
  description:
    "Averidi helps small and mid-sized businesses turn business data into clearer decisions with practical analytics, reporting, dashboards, forecasting and modeling.",
  logoPath: "/brand/averidi-logo.png",
  faviconPath: "/favicon.png",
  appleIconPath: "/apple-touch-icon.png",
  socialImagePath: "/opengraph-image",
  contact: {
    email: "support@averidi.com",
    phone: "+12147953393",
    phoneDisplay: "+1 214-795-3393",
    address: {
      streetAddress: "1501 S Greeley Hwy Unit 44",
      addressLocality: "Cheyenne",
      addressRegion: "WY",
      postalCode: "82007",
      addressCountry: "US",
      countryName: "United States",
    },
  },
} as const;

export const BRAND_TITLE = `${BRAND.name} | ${BRAND.descriptor}`;
