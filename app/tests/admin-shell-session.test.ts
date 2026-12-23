import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const shell=readFileSync("components/admin/AdminShell.tsx","utf8");

test("admin shell validates the session rather than each pathname",()=>{
  assert.match(shell,/const \[sessionValidated, setSessionValidated\] = useState\(false\)/);
  assert.match(shell,/fetch\("\/api\/admin\/session", \{ credentials: "include", cache: "no-store" \}\)/);
  assert.match(shell,/setSessionValidated\(true\)/);
  assert.match(shell,/\}, \[router\]\);/);
  assert.doesNotMatch(shell,/validatedPath|setValidatedPath/);
});

test("admin navigation stays rendered after initial session validation",()=>{
  assert.match(shell,/if \(!sessionValidated\) \{/);
  assert.doesNotMatch(shell,/sessionValidated\s*!==\s*pathname|validatedPath\s*!==\s*pathname/);
});

test("admin notification polling waits for validation and keeps its existing cadence",()=>{
  assert.match(shell,/pathname === "\/admin\/login" \|\| !sessionValidated/);
  assert.match(shell,/window\.setInterval\(\(\) => \{ void refreshNotifications\(\); \}, 30000\)/);
  assert.match(shell,/\[pathname, sessionValidated\]/);
});
