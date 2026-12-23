import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { dashboardAdminBridgeJwks, issueDashboardAdminBridgeToken } from "../lib/dashboard-admin-bridge";

test("website issues a four-minute RS256 Dashboard admin token and publishes only its matching public key", () => {
  const previous = {
    issuer: process.env.DASHBOARD_ADMIN_BRIDGE_ISSUER,
    audience: process.env.DASHBOARD_ADMIN_BRIDGE_AUDIENCE,
    kid: process.env.DASHBOARD_ADMIN_BRIDGE_KID,
    privateKey: process.env.DASHBOARD_ADMIN_BRIDGE_PRIVATE_KEY,
    publicKey: process.env.DASHBOARD_ADMIN_BRIDGE_PUBLIC_KEY,
  };
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.DASHBOARD_ADMIN_BRIDGE_ISSUER = "https://www.averidi.com";
  process.env.DASHBOARD_ADMIN_BRIDGE_AUDIENCE = "averidi-dashboard-admin";
  process.env.DASHBOARD_ADMIN_BRIDGE_KID = "website-admin-test-key";
  process.env.DASHBOARD_ADMIN_BRIDGE_PRIVATE_KEY = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  process.env.DASHBOARD_ADMIN_BRIDGE_PUBLIC_KEY = pair.publicKey.export({ type: "spki", format: "pem" }).toString();

  try {
    const token = issueDashboardAdminBridgeToken("dashboard:manage");
    const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
    const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    assert.deepEqual(header, { alg: "RS256", typ: "JWT", kid: "website-admin-test-key" });
    assert.equal(payload.iss, "https://www.averidi.com");
    assert.equal(payload.aud, "averidi-dashboard-admin");
    assert.equal(payload.sub, "averidi-website-admin");
    assert.equal(payload.token_use, "access");
    assert.equal(payload.integration, "averidi-dashboard-admin-v1");
    assert.deepEqual(payload.dashboard_permissions, ["dashboard:manage"]);
    assert.equal(payload.exp - payload.iat, 240);
    assert.equal(typeof payload.jti, "string");
    assert.equal(verify("RSA-SHA256", Buffer.from(encodedHeader + "." + encodedPayload), pair.publicKey, Buffer.from(encodedSignature, "base64url")), true);

    const jwks = dashboardAdminBridgeJwks();
    assert.equal(jwks.keys.length, 1);
    assert.equal(jwks.keys[0].kid, header.kid);
    assert.equal(jwks.keys[0].use, "sig");
    assert.equal("d" in jwks.keys[0], false);
  } finally {
    const restore = (key: string, value: string | undefined) => value === undefined ? delete process.env[key] : process.env[key] = value;
    restore("DASHBOARD_ADMIN_BRIDGE_ISSUER", previous.issuer);
    restore("DASHBOARD_ADMIN_BRIDGE_AUDIENCE", previous.audience);
    restore("DASHBOARD_ADMIN_BRIDGE_KID", previous.kid);
    restore("DASHBOARD_ADMIN_BRIDGE_PRIVATE_KEY", previous.privateKey);
    restore("DASHBOARD_ADMIN_BRIDGE_PUBLIC_KEY", previous.publicKey);
  }
});
