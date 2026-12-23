import { NextResponse } from "next/server";
import { isAdmin } from "@/app/api/admin/auth";
import { sameOrigin } from "@/lib/auth";
import { issueDashboardAdminBridgeToken, type DashboardAdminPermission } from "@/lib/dashboard-admin-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ segments: string[] }> };
const id = "[A-Za-z0-9_-]{1,128}";
const routeRules: Array<{ path: RegExp; methods: string[] }> = [
  { path: /^overview$/, methods: ["GET"] },
  { path: /^workspaces$/, methods: ["GET"] },
  { path: new RegExp("^workspaces/" + id + "$"), methods: ["GET", "PATCH"] },
  { path: new RegExp("^workspaces/" + id + "/usage$"), methods: ["GET"] },
  { path: new RegExp("^workspaces/" + id + "/subscription$"), methods: ["GET", "PUT"] },
  { path: new RegExp("^workspaces/" + id + "/subscription/hold$"), methods: ["PUT"] },
  { path: new RegExp("^workspaces/" + id + "/subscription/cancel$"), methods: ["POST"] },
  { path: new RegExp("^workspaces/" + id + "/subscription/plan-change$"), methods: ["POST"] },
  { path: new RegExp("^workspaces/" + id + "/members$"), methods: ["GET", "POST"] },
  { path: new RegExp("^workspaces/" + id + "/members/" + id + "$"), methods: ["PUT", "DELETE"] },
  { path: new RegExp("^workspaces/" + id + "/billing$"), methods: ["GET", "PUT"] },
  { path: new RegExp("^workspaces/" + id + "/billing/reconcile$"), methods: ["POST"] },
  { path: new RegExp("^workspaces/" + id + "/billing/checkout$"), methods: ["POST"] },
  { path: new RegExp("^workspaces/" + id + "/invoices$"), methods: ["GET"] },
  { path: new RegExp("^workspaces/" + id + "/datasets/" + id + "/diagnostics$"), methods: ["GET"] },
  { path: /^users$/, methods: ["GET"] },
  { path: /^subscriptions$/, methods: ["GET"] },
  { path: new RegExp("^users/" + id + "$"), methods: ["GET", "PATCH"] },
  { path: new RegExp("^users/" + id + "/sessions$"), methods: ["POST"] },
  { path: new RegExp("^users/" + id + "/access$"), methods: ["PUT"] },
  { path: /^jobs$/, methods: ["GET"] },
  { path: /^account-erasures$/, methods: ["GET"] },
  { path: new RegExp("^account-erasures/" + id + "$"), methods: ["POST"] },
  { path: /^mutations$/, methods: ["GET"] },
  { path: /^audit$/, methods: ["GET"] },
  { path: /^connectors$/, methods: ["GET"] },
  { path: /^operations$/, methods: ["GET"] },
  { path: /^plans$/, methods: ["GET", "PUT"] },
  { path: /^discounts$/, methods: ["GET", "PUT"] },
  { path: /^billing\/events$/, methods: ["GET"] },
  { path: /^support$/, methods: ["GET"] },
  { path: new RegExp("^support/" + id + "$"), methods: ["GET", "PATCH"] },
  { path: /^configuration$/, methods: ["GET", "PUT"] },
];

function jsonError(error: string, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store", ...extraHeaders } });
}

async function readBoundedBody(request: Request) {
  if (!request.body) return null;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > 1_048_576) throw new Error("BODY_TOO_LARGE");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 1_048_576) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

function dashboardOrigin() {
  const raw = (process.env.DASHBOARD_UPSTREAM_URL || "http://127.0.0.1:3002").trim();
  const url = new URL(raw);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))) {
    throw new Error("Dashboard upstream must be an HTTPS origin or a local loopback origin.");
  }
  return url;
}

async function handle(request: Request, context: RouteContext) {
  if (!isAdmin(request)) return jsonError("ADMIN_AUTHENTICATION_REQUIRED", 401);
  const method = request.method.toUpperCase();
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) return jsonError("METHOD_NOT_ALLOWED", 405, { Allow: "GET, POST, PUT, PATCH, DELETE" });
  if (method !== "GET" && !sameOrigin(request)) return jsonError("CROSS_ORIGIN_REQUEST", 403);

  const { segments } = await context.params;
  if (!segments?.length || segments.some((part) => !new RegExp("^" + id + "$").test(part))) return jsonError("NOT_FOUND", 404);
  const matched = routeRules.find((rule) => rule.path.test(segments.join("/")));
  if (!matched) return jsonError("NOT_FOUND", 404);
  if (!matched.methods.includes(method)) return jsonError("METHOD_NOT_ALLOWED", 405, { Allow: matched.methods.join(", ") });

  let body: Buffer | null = null;
  try {
    if (method !== "GET") {
      body = await readBoundedBody(request);
      if (body?.length && !(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
        return jsonError("JSON_REQUIRED", 415);
      }
    }
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
    return jsonError(tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST_BODY", tooLarge ? 413 : 400);
  }

  const permission: DashboardAdminPermission = method === "GET" ? "dashboard:read" : "dashboard:manage";
  try {
    const upstreamUrl = dashboardOrigin();
    upstreamUrl.pathname = "/dashboard/app/api/admin/v1/" + segments.map(encodeURIComponent).join("/");
    upstreamUrl.search = new URL(request.url).search;
    const token = issueDashboardAdminBridgeToken(permission);
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
        ...(body?.length ? { "Content-Type": "application/json" } : {}),
      },
      ...(body?.length ? { body: new Uint8Array(body) } : {}),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (upstream.status >= 300 && upstream.status < 400) return jsonError("DASHBOARD_REDIRECT_REJECTED", 502);
    const headers = new Headers({ "Cache-Control": "private, no-store" });
    const contentType = upstream.headers.get("content-type");
    if (contentType) headers.set("Content-Type", contentType);
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) headers.set("Retry-After", retryAfter);
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return jsonError("DASHBOARD_ADMIN_UNAVAILABLE", 503);
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
