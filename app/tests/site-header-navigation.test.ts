import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const layout=readFileSync("app/layout.tsx","utf8");
const css=readFileSync("app/globals.css","utf8");
const accountLink=readFileSync("components/HeaderAccountLink.tsx","utf8");
const navigation=readFileSync("components/SiteNavigation.tsx","utf8");
const sessionRoute=readFileSync("app/api/auth/session/route.ts","utf8");
const headerMarkup=layout.slice(layout.indexOf('<header className="site-header">'),layout.indexOf("</header>")+9);

test("primary header keeps focused navigation with Home and Services discovery",()=>{
 for(const href of ["/","/services","/portfolio","/insights","/about","/contact","/start"]) assert.ok(navigation.includes('href="'+href+'"'));
 assert.ok(headerMarkup.includes("<SiteNavigation />"));
 assert.ok(navigation.includes("<HeaderAccountLink onNavigate={closeMenu} />"));
 assert.ok(navigation.includes(">Home</"));
 for(const label of ["Averidi Analyst","How It Works"]) assert.ok(!navigation.includes(">"+label+"<"));
 assert.ok(navigation.includes('"nav-dropdown-menu" + (servicesOpen'));
 assert.ok(navigation.includes("presentedServices.map"));
 assert.ok(headerMarkup.includes('href="/" className="brand"'));
 assert.ok(navigation.includes('className="nav-cta"'));
 assert.ok(navigation.includes(">Start a Project</Link>"));
});

test("secondary destinations remain discoverable outside the primary header",()=>{
 for(const link of [
  '<Link href="/services/averidi-analyst">Averidi Analyst</Link>',
  '<Link href="/contact">Contact</Link>',
  '<Link href="/methodology">Methodology</Link>',
 ]) assert.ok(layout.includes(link));
});

test("header keeps desktop navigation and collapses mobile links into an overlay",()=>{
 assert.ok(css.includes(".site-header .nav-links{flex-wrap:nowrap;justify-content:flex-end;min-width:0}"));
 assert.ok(css.includes("@media(max-width:900px){"));
 assert.ok(css.includes(".site-header .nav-links{display:none;position:absolute"));
 assert.ok(css.includes(".site-header .nav-links.is-open{display:flex}"));
 assert.ok(css.includes(".site-header .nav-mobile-cta{display:inline-flex"));
});

test("header account destination follows the customer session without making the root layout dynamic",()=>{
 assert.ok(accountLink.includes('fetch("/api/auth/session",{cache:"no-store"})'));
 assert.ok(accountLink.includes('authenticated?"/account":"/account/login"'));
 assert.ok(accountLink.includes('authenticated?"Account":"Login"'));
 assert.ok(accountLink.includes("onClick={onNavigate}"));
 assert.ok(sessionRoute.includes("getSessionUser"));
 assert.ok(sessionRoute.includes("authenticated:Boolean(user)"));
 assert.ok(sessionRoute.includes("status:200"));
 assert.ok(sessionRoute.includes('Cache-Control":"private, no-store"'));
 assert.ok(!layout.includes("getSessionUser")&&!layout.includes("getSessionContext")&&!layout.includes("cookies("));
});
