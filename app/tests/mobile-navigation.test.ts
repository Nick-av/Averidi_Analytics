import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const navigation = readFileSync(new URL("../components/SiteNavigation.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const accountLink = readFileSync(new URL("../components/HeaderAccountLink.tsx", import.meta.url), "utf8");

test("mobile navigation is collapsed into an accessible toggle", () => {
  assert.ok(navigation.includes("aria-expanded={menuOpen}"));
  assert.ok(navigation.includes('aria-controls="site-main-navigation"'));
  assert.ok(navigation.includes('event.key === "Escape"'));
  assert.ok(navigation.includes("<HeaderAccountLink onNavigate={closeMenu} />"));
  assert.ok(accountLink.includes("onClick={onNavigate}"));
  assert.ok(styles.includes("@media(max-width:900px){"));
  assert.ok(styles.includes(".site-header .nav-links{display:none;position:absolute"));
  assert.ok(styles.includes(".site-header .nav-links.is-open{display:flex}"));
});

test("mobile navigation keeps the project action visible and exposes individual services on demand", () => {
  assert.ok(navigation.includes('className="nav-mobile-cta"'));
  assert.ok(navigation.includes('href="/start"'));
  assert.ok(navigation.includes("aria-expanded={servicesOpen}"));
  assert.ok(navigation.includes("presentedServices.map"));
  assert.ok(styles.includes(".site-header .nav-dropdown-menu.is-open{display:grid}"));
  assert.ok(styles.includes("max-height:calc(100dvh - 64px)"));
});
