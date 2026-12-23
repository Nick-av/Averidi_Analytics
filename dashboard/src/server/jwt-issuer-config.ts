export type DashboardJwtIssuerConfig = Readonly<{issuer:string;audience:string;jwksUrl:string}>;

export function validateDashboardJwtIssuerConfig(input: DashboardJwtIssuerConfig): DashboardJwtIssuerConfig {
  let issuer: URL, jwks: URL;
  try { issuer = new URL(input.issuer); jwks = new URL(input.jwksUrl); }
  catch { throw new Error("Dashboard token issuer URLs are invalid."); }
  const localDevelopmentJwks = process.env.NODE_ENV !== "production" &&
    process.env.DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS === "true" &&
    jwks.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(jwks.hostname);
  if (issuer.protocol !== "https:" || (jwks.protocol !== "https:" && !localDevelopmentJwks))
    throw new Error("Dashboard token issuer requires HTTPS, except for a local development JWKS endpoint.");
  if (issuer.username || issuer.password || issuer.hash || issuer.search ||
      jwks.username || jwks.password || jwks.hash || jwks.search)
    throw new Error("Dashboard token issuer URLs must not contain credentials or fragments.");
  if (!input.audience.trim() || input.audience.length > 256)
    throw new Error("Dashboard token issuer audience is invalid.");
  if (!localDevelopmentJwks && issuer.origin !== jwks.origin)
    throw new Error("Dashboard token issuer JWKS must share the issuer origin.");
  // The configured issuer must match the JWT 'iss' claim exactly.
  return Object.freeze({...input});
}
