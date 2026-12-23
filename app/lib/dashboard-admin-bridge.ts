import { createPrivateKey, createPublicKey, randomUUID, sign, type KeyObject } from "node:crypto";

export type DashboardAdminPermission = "dashboard:read" | "dashboard:manage";

type BridgeKeys = {
  issuer: string;
  audience: string;
  kid: string;
  jwksUrl: string;
  privateKey: KeyObject;
  publicJwk: { kty: string; n: string; e: string };
};

function pem(value: string | undefined, name: string) {
  if (!value?.trim()) throw new Error(name + " is not configured.");
  return value.replace(/\\n/g, "\n").trim();
}

function loadBridgeKeys(): BridgeKeys {
  const rawIssuer = process.env.DASHBOARD_ADMIN_BRIDGE_ISSUER?.trim();
  const audience = process.env.DASHBOARD_ADMIN_BRIDGE_AUDIENCE?.trim();
  const kid = process.env.DASHBOARD_ADMIN_BRIDGE_KID?.trim();
  if (!rawIssuer || !audience || audience.length > 256 || !kid || !/^[A-Za-z0-9._-]{1,128}$/.test(kid)) {
    throw new Error("Dashboard administrator bridge issuer configuration is incomplete.");
  }

  let issuerUrl: URL;
  try { issuerUrl = new URL(rawIssuer); } catch { throw new Error("Dashboard administrator bridge issuer is invalid."); }
  if (issuerUrl.protocol !== "https:" || issuerUrl.username || issuerUrl.password || issuerUrl.search || issuerUrl.hash ||
      issuerUrl.pathname !== "/" || rawIssuer.replace(/\/$/, "") !== issuerUrl.origin) {
    throw new Error("Dashboard administrator bridge issuer must be an HTTPS origin.");
  }

  const privateKey = createPrivateKey(pem(process.env.DASHBOARD_ADMIN_BRIDGE_PRIVATE_KEY, "Dashboard administrator bridge private key"));
  const publicKey = createPublicKey(pem(process.env.DASHBOARD_ADMIN_BRIDGE_PUBLIC_KEY, "Dashboard administrator bridge public key"));
  if (privateKey.asymmetricKeyType !== "rsa" || publicKey.asymmetricKeyType !== "rsa" ||
      (privateKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
    throw new Error("Dashboard administrator bridge requires an RSA key pair of at least 2048 bits.");
  }

  const privatePublic = createPublicKey(privateKey).export({ format: "jwk" }) as { n?: string; e?: string };
  const configuredPublic = publicKey.export({ format: "jwk" }) as { n?: string; e?: string; kty?: string };
  if (!privatePublic.n || !privatePublic.e || privatePublic.n !== configuredPublic.n || privatePublic.e !== configuredPublic.e) {
    throw new Error("Dashboard administrator bridge public and private keys do not match.");
  }

  return {
    issuer: issuerUrl.origin,
    audience,
    kid,
    jwksUrl: new URL("/.well-known/dashboard-admin-jwks.json", issuerUrl).toString(),
    privateKey,
    publicJwk: { kty: "RSA", n: configuredPublic.n, e: configuredPublic.e },
  };
}

export function dashboardAdminBridgeJwks() {
  const keys = loadBridgeKeys();
  return { keys: [{ ...keys.publicJwk, kid: keys.kid, alg: "RS256", use: "sig", key_ops: ["verify"] }] };
}

export function issueDashboardAdminBridgeToken(permission: DashboardAdminPermission) {
  const keys = loadBridgeKeys();
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "RS256", typ: "JWT", kid: keys.kid });
  const payload = encode({
    iss: keys.issuer,
    sub: "averidi-website-admin",
    aud: keys.audience,
    iat: now,
    exp: now + 240,
    jti: randomUUID(),
    token_use: "access",
    integration: "averidi-dashboard-admin-v1",
    dashboard_permissions: [permission],
  });
  const signingInput = header + "." + payload;
  const signature = sign("RSA-SHA256", Buffer.from(signingInput), keys.privateKey).toString("base64url");
  return signingInput + "." + signature;
}
