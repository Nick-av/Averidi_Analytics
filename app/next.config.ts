import type { NextConfig } from "next";

const serviceRedirects = [
  ["data-cleaning", "data-cleaning-exploration"],
  ["data-preparation", "data-cleaning-exploration"],
  ["data-consolidation", "data-cleaning-exploration"],
  ["kpi-analysis", "business-performance-analysis"],
  ["sales-analysis", "business-performance-analysis"],
  ["marketing-analysis", "business-performance-analysis"],
  ["customer-analysis", "business-performance-analysis"],
  ["business-report", "dashboards-reporting"],
  ["business-dashboard", "dashboards-reporting"],
  ["forecasting", "forecasting-planning"],
] as const;

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} https://www.paypal.com https://www.sandbox.paypal.com`,
  "connect-src 'self' https://www.paypal.com https://www.sandbox.paypal.com",
  "frame-src 'self' https://www.paypal.com https://www.sandbox.paypal.com",
  ...(process.env.NODE_ENV === "production" ? ["upgrade-insecure-requests"] : []),
].join("; ");

const config: NextConfig = {
  experimental: {
    agentUpgrade: "security",
  },
  allowedDevOrigins: ["*.cs-asia-east1-vger.cloudshell.dev"],
  outputFileTracingIncludes: {
    "/api/analyst/report": ["./node_modules/@fontsource/noto-sans/{400,700}.css", "./node_modules/@fontsource/noto-sans/files/*-{400,700}-normal.woff", "./node_modules/@fontsource/noto-sans-jp/{400,700}.css", "./node_modules/@fontsource/noto-sans-jp/files/*-{400,700}-normal.woff"],
  },
  // Proxy the independently hosted Dashboard through the canonical website origin.
  // The Dashboard Next.js service must listen on this host/port in production.
  // Override DASHBOARD_UPSTREAM_URL when the production topology uses another private origin.
  async rewrites() {
    const dashboardUpstream = (process.env.DASHBOARD_UPSTREAM_URL || "http://127.0.0.1:3002").replace(/\/+$/, "");
    return [
      {
        source: "/dashboard/app/:path*",
        destination: `${dashboardUpstream}/dashboard/app/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "averidi.com" }],
        destination: "https://www.averidi.com/:path*",
        permanent: true,
      },
      ...serviceRedirects.map(([from, to]) => ({
        source: "/services/" + from,
        destination: "/services/" + to,
        permanent: true,
      })),
      ...serviceRedirects.map(([from, to]) => ({
        source: "/order/" + from,
        destination: "/services/" + to,
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
            : []),
        ],
      },
    ];
  },
};

export default config;
