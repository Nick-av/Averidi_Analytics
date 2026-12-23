import {test} from "node:test";
import assert from "node:assert/strict";
import {verifyDashboardAdminBridgeToken} from "../src/server/admin-bridge";
import {validateDashboardJwtIssuerConfig} from "../src/server/jwt-issuer-config";
const mutableEnv = process.env as unknown as Record<string,string|undefined>;
test("bridge is disabled unless explicitly configured and never trusts unsigned claims",async()=>{
 const old=process.env.DASHBOARD_ADMIN_BRIDGE_ENABLED;
 try {
  delete process.env.DASHBOARD_ADMIN_BRIDGE_ENABLED;
  assert.equal(await verifyDashboardAdminBridgeToken("forged","dashboard:manage"),null);
  process.env.DASHBOARD_ADMIN_BRIDGE_ENABLED="true";
  assert.equal(await verifyDashboardAdminBridgeToken("forged","dashboard:manage"),null);
 }finally{
  if(old===undefined)delete process.env.DASHBOARD_ADMIN_BRIDGE_ENABLED;else process.env.DASHBOARD_ADMIN_BRIDGE_ENABLED=old;
 }
});

test("local loopback JWKS is allowed only outside production and keeps the HTTPS issuer",()=>{
 const previous=mutableEnv.NODE_ENV;
 const previousLoopback=process.env.DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS;
 try{
  mutableEnv.NODE_ENV="development";
  delete process.env.DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS;
  assert.throws(()=>validateDashboardJwtIssuerConfig({
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"http://127.0.0.1:3000/.well-known/dashboard-admin-jwks.json",
  }));
  process.env.DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS="true";
  assert.deepEqual(validateDashboardJwtIssuerConfig({
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"http://127.0.0.1:3000/.well-known/dashboard-admin-jwks.json",
  }),{
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"http://127.0.0.1:3000/.well-known/dashboard-admin-jwks.json",
  });
  assert.throws(()=>validateDashboardJwtIssuerConfig({
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"http://192.168.1.10/.well-known/dashboard-admin-jwks.json",
  }));
  mutableEnv.NODE_ENV="production";
  assert.throws(()=>validateDashboardJwtIssuerConfig({
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"http://127.0.0.1:3000/.well-known/dashboard-admin-jwks.json",
  }));
 }finally{
  if(previous===undefined)delete mutableEnv.NODE_ENV;else mutableEnv.NODE_ENV=previous;
  if(previousLoopback===undefined)delete process.env.DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS;else process.env.DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS=previousLoopback;
 }
});

test("production HTTPS JWKS must remain on the configured issuer origin",()=>{
 const previous=mutableEnv.NODE_ENV;
 try{
  mutableEnv.NODE_ENV="production";
  assert.throws(()=>validateDashboardJwtIssuerConfig({
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"https://other.example/.well-known/dashboard-admin-jwks.json",
  }));
  assert.doesNotThrow(()=>validateDashboardJwtIssuerConfig({
   issuer:"https://example.test",
   audience:"averidi-dashboard-admin",
   jwksUrl:"https://example.test/.well-known/dashboard-admin-jwks.json",
  }));
 }finally{
  if(previous===undefined)delete mutableEnv.NODE_ENV;else mutableEnv.NODE_ENV=previous;
 }
});
