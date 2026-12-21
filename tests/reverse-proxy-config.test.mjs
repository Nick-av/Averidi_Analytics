import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const config=await readFile(new URL('../deploy/nginx/averidi-dashboard-location.conf',import.meta.url),'utf8');
const hosting=await readFile(new URL('../docs/hosting-reverse-proxy.md',import.meta.url),'utf8');
const next=await readFile(new URL('../next.config.ts',import.meta.url),'utf8');
const host=await readFile(new URL('../scripts/releases/host.mjs',import.meta.url),'utf8');

test('proxy owns only the Dashboard base path and preserves it upstream',()=>{
 assert.match(config,/location = \/dashboard\/app\s*\{/);
 assert.match(config,/location \^~ \/dashboard\/app\/\s*\{/);
 assert.match(config,/proxy_pass http:\/\/127\.0\.0\.1:3002;/);
 assert.doesNotMatch(config,/proxy_pass http:\/\/127\.0\.0\.1:3002\//);
 assert.match(next,/basePath:\s*["']\/dashboard\/app["']/);
 assert.match(host,/--hostname','127\.0\.0\.1'/);
});

test('proxy overwrites the trusted client IP header and forwards canonical request metadata',()=>{
 assert.match(config,/proxy_set_header X-Dashboard-Client-IP \$remote_addr;/);
 assert.match(config,/proxy_set_header Host \$host;/);
 assert.match(config,/proxy_set_header X-Forwarded-Proto \$scheme;/);
 assert.match(host,/DASHBOARD_RATE_LIMIT_TRUST_PROXY/);
 assert.match(host,/x-dashboard-client-ip/);
});

test('proxy configuration documents upload sizing and operational verification',()=>{
 assert.match(config,/client_max_body_size 26m;/);
 assert.match(hosting,/DASHBOARD_MAX_FILE_MB/);
 assert.match(hosting,/nginx -t/);
 assert.match(hosting,/public HTTPS origin/);
 assert.match(hosting,/must remain operationally pending/);
});
