import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword,verifyPassword,normalizeEmail,isValidEmail,isValidPassword,sameOrigin } from "../lib/auth";
import { readFileSync } from "node:fs";

test("password hashes verify correctly",()=>{
 const password="Correct-Horse-Battery-Staple-123";
 const hash=hashPassword(password);
 assert.notEqual(hash,password);
 assert.equal(verifyPassword(password,hash),true);
});

test("wrong password is rejected",()=>{
 const hash=hashPassword("Correct-Horse-Battery-Staple-123");
 assert.equal(verifyPassword("wrong-password",hash),false);
});

test("email normalization and validation are consistent",()=>{
 assert.equal(normalizeEmail(" USER@Example.COM "),"user@example.com");
 assert.equal(isValidEmail("user@example.com"),true);
 assert.equal(isValidEmail("user@"),false);
});

test("password length is bounded",()=>{
 assert.equal(isValidPassword("12345678"),true);
 assert.equal(isValidPassword("1234567"),false);
 assert.equal(isValidPassword("a".repeat(129)),false);
});

test("same-origin protection rejects cross-origin requests",()=>{
 const same=new Request("https://example.com/api/auth/login",{headers:{origin:"https://example.com"}});
 const cross=new Request("https://example.com/api/auth/login",{headers:{origin:"https://evil.example"}});
 assert.equal(sameOrigin(same),true);
 assert.equal(sameOrigin(cross),false);
});

test("same-origin protection supports TLS-terminating development proxies without trusting a foreign origin",()=>{
 const proxiedSame=new Request("http://0.0.0.0:3000/api/analytics",{headers:{
  host:"special-yodel-v6qr49j5grvjhpp65-3000.app.github.dev",
  origin:"https://special-yodel-v6qr49j5grvjhpp65-3000.app.github.dev",
  "x-forwarded-proto":"https",
 }});
 const proxiedCross=new Request("http://0.0.0.0:3000/api/analytics",{headers:{
  host:"special-yodel-v6qr49j5grvjhpp65-3000.app.github.dev",
  origin:"https://evil.example",
  "x-forwarded-proto":"https",
 }});
 assert.equal(sameOrigin(proxiedSame),true);
 assert.equal(sameOrigin(proxiedCross),false);
});


test("login throttling counts credential failures rather than successful sign-ins",()=>{
 const source=readFileSync("app/api/auth/login/route.ts","utf8");
 assert.match(source,/LOGIN_ACCOUNT_FAILURE_LIMIT=7/);
 assert.match(source,/LOGIN_RATE_WINDOW_MS=10\*60\*1000/);
 assert.match(source,/LOGIN_IP_REQUEST_LIMIT=40/);
 assert.match(source,/checkRateLimit\(accountKey,LOGIN_ACCOUNT_FAILURE_LIMIT,LOGIN_RATE_WINDOW_MS\)/);
 assert.match(source,/!user\?\.passwordHash\|\|!verifyPassword\(p,user\.passwordHash\)[\s\S]*recordRateLimitFailure\(accountKey,LOGIN_RATE_WINDOW_MS\)/);
 assert.match(source,/if\(!user\.emailVerifiedAt\)[\s\S]*resetRateLimit\(accountKey\)/);
 assert.doesNotMatch(source,/consumeRateLimit\("login:account:"\+e/);
});

test("login preserves generic credential errors and IP abuse protection",()=>{
 const source=readFileSync("app/api/auth/login/route.ts","utf8");
 assert.match(source,/consumeRateLimit\("login:ip:"\+ip,LOGIN_IP_REQUEST_LIMIT,LOGIN_RATE_WINDOW_MS\)/);
 assert.match(source,/Email or password is incorrect\./);
 assert.match(source,/sameOrigin\(req\)/);
 assert.match(source,/Please verify your email before signing in\./);
});

test("admin login logs unexpected server failures only through the sanitized development logger",()=>{
 const source=readFileSync("app/api/admin/login/route.ts","utf8");
 const logger=readFileSync("lib/dev-server-log.ts","utf8");
 assert.match(source,/logServerError\("api\/admin\/login", error\)/);
 assert.match(source,/Unable to sign in\./);
 assert.doesNotMatch(source,/console\.error/);
 assert.match(logger,/process\.env\.NODE_ENV!==["']development["']/);
 assert.doesNotMatch(logger,/ADMIN_PASSWORD|ADMIN_TOKEN|cookie|authorization/i);
});
