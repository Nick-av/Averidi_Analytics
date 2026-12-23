"use client";

import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Row = Record<string, unknown>;
type Section = {
  id: string;
  label: string;
  endpoint: string;
  description: string;
};
const sections: Section[] = [
  { id: "overview", label: "Overview", endpoint: "overview", description: "Dashboard-wide usage, subscription, support and operational totals." },
  { id: "workspaces", label: "Workspaces", endpoint: "workspaces", description: "Workspace inventory, usage, subscription and billing records." },
  { id: "users", label: "Users", endpoint: "users", description: "Customer profiles, account status, memberships and active sessions." },
  { id: "subscriptions", label: "Subscriptions", endpoint: "subscriptions", description: "Central subscription register with plan, provider, billing dates and access controls." },
  { id: "jobs", label: "Jobs", endpoint: "jobs", description: "Background job status and bounded diagnostic metadata." },
  { id: "connectors", label: "Connectors", endpoint: "connectors", description: "Provider status and credential availability metadata." },
  { id: "operations", label: "Operations", endpoint: "operations", description: "Operational events and service metrics." },
  { id: "billing-events", label: "Billing events", endpoint: "billing/events", description: "Dashboard-owned billing event history." },
  { id: "support", label: "Support", endpoint: "support", description: "Customer support cases and audited status transitions." },
  { id: "configuration", label: "Configuration", endpoint: "configuration", description: "Allowlisted operational settings. Secrets and release controls are not editable here." },
  { id: "audit", label: "Audit log", endpoint: "audit", description: "Administrative actor, action and workspace audit history." },
  { id: "mutations", label: "Mutation history", endpoint: "mutations", description: "Recorded application mutation metadata." },
  { id: "account-erasures", label: "Account erasures", endpoint: "account-erasures", description: "Account-erasure request status and controlled billing reconciliation." },
];

const panelStyle: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 20 };
const buttonStyle: React.CSSProperties = { border: 0, borderRadius: 8, padding: "9px 13px", background: "#172554", color: "#fff", fontWeight: 600, cursor: "pointer" };
const mutedStyle: React.CSSProperties = { color: "#64748b", fontSize: 13 };

function display(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export default function DashboardAdminPage() {
  const [active, setActive] = useState("overview");
  const [payload, setPayload] = useState<Row>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [supportStatus, setSupportStatus] = useState("IN_PROGRESS");
  const [supportNote, setSupportNote] = useState("");
  const [configKey, setConfigKey] = useState("");
  const [configValue, setConfigValue] = useState("true");
  const [configReason, setConfigReason] = useState("");
  const [erasureReason, setErasureReason] = useState("");
  const [userReason, setUserReason] = useState("");
  const [userDisplayName, setUserDisplayName] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState("ALL");
  const [userStatus, setUserStatus] = useState("ALL");
  const [subscriptionProvider, setSubscriptionProvider] = useState("ALL");
  const searchTermRef = useRef(searchTerm);
  const subscriptionStatusRef = useRef(subscriptionStatus);
  const userStatusRef = useRef(userStatus);
  const subscriptionProviderRef = useRef(subscriptionProvider);
  searchTermRef.current = searchTerm;
  subscriptionStatusRef.current = subscriptionStatus;
  userStatusRef.current = userStatus;
  subscriptionProviderRef.current = subscriptionProvider;
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState("VIEWER");

  const current = sections.find((section) => section.id === active) ?? sections[0];
  const items = useMemo(() => Array.isArray(payload.items) ? payload.items as Row[] : [], [payload]);
  const catalog = useMemo(() => Array.isArray(payload.catalog) ? payload.catalog as Row[] : [], [payload]);

  const load = useCallback(async (sectionId: string, cursor?: string) => {
    const section = sections.find((entry) => entry.id === sectionId);
    if (!section) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const query = section.endpoint === "overview" ? "" : "?limit=50" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "") + (["users", "subscriptions"].includes(section.endpoint) && searchTermRef.current.trim() ? "&q=" + encodeURIComponent(searchTermRef.current.trim()) : "") + (section.endpoint === "subscriptions" && subscriptionStatusRef.current !== "ALL" ? "&status=" + encodeURIComponent(subscriptionStatusRef.current) : "") + (section.endpoint === "subscriptions" && subscriptionProviderRef.current !== "ALL" ? "&provider=" + encodeURIComponent(subscriptionProviderRef.current) : "") + (section.endpoint === "users" && userStatusRef.current !== "ALL" ? "&status=" + encodeURIComponent(userStatusRef.current) : "");
      const response = await fetch("/api/admin/dashboard/" + section.endpoint + query, {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (response.status === 401) {
        window.location.assign("/admin/login");
        return;
      }
      const result = await response.json() as Row;
      if (!response.ok) throw new Error(String(result.error ?? "Unable to load Dashboard administration data."));
      if (cursor && Array.isArray(result.items)) {
        setPayload((previous) => ({ ...result, items: [...(Array.isArray(previous.items) ? previous.items as Row[] : []), ...result.items as Row[]] }));
      } else {
        setPayload(result);
      }
      setSelected(null);
      setDetail(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load Dashboard administration data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let activeRequest = true;
    fetch("/api/admin/session", { credentials: "include", cache: "no-store" })
      .then((response) => {
        if (!activeRequest) return;
        if (!response.ok) window.location.assign("/admin/login");
        else void load("overview");
      })
      .catch(() => { if (activeRequest) window.location.assign("/admin/login"); });
    return () => { activeRequest = false; };
  }, [load]);

  useEffect(() => {
    if (active !== "overview") void load(active);
  }, [active, load]);

  async function mutate(path: string, method: string, body: Row) {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/dashboard/" + path, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as Row;
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(String(result.error ?? "The administrative change was rejected."));
      if (typeof result.approvalUrl === "string" || result.status === "SCHEDULED" || result.status === "AWAITING_NEXT_BILLING_CYCLE") {
        setDetail(result);
        setNotice(typeof result.approvalUrl === "string" ? "Customer approval is required. The PayPal approval URL is shown in the details below." : "The plan change is scheduled for the next successful renewal. The effective date is shown below.");
        return;
      }
      await load(active);
      setNotice("The change was saved and recorded by Dashboard.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The administrative change failed.");
    } finally {
      setLoading(false);
    }
  }

  async function openUserDetail() {
    if (!selected?.id) return;
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/dashboard/users/" + encodeURIComponent(String(selected.id)), { cache: "no-store" });
      const result = await response.json() as Row;
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(String(result.error ?? "Unable to load customer profile."));
      setDetail(result);
      setUserDisplayName(String((result.user as Row | undefined)?.displayName ?? ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load customer profile.");
    } finally { setLoading(false); }
  }

  async function openWorkspaceResource(resource: string) {
    if (!selected?.id) return;
    setLoading(true);
    setError("");
    try {
      const resourceId = active === "subscriptions" ? selected.workspaceId : selected.id;
      const response = await fetch("/api/admin/dashboard/workspaces/" + encodeURIComponent(String(resourceId)) + "/" + resource, { cache: "no-store" });
      const result = await response.json() as Row;
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(String(result.error ?? "Unable to load workspace details."));
      setDetail(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load workspace details.");
    } finally { setLoading(false); }
  }

  function chooseRow(row: Row) {
    setSelected(row);
    setDetail(null);
    setWorkspaceName(String(row.name ?? ""));
    const currentStatus = String(row.status ?? "OPEN");
    setSupportStatus(({ OPEN: "IN_PROGRESS", IN_PROGRESS: "RESOLVED", RESOLVED: "CLOSED", CLOSED: "OPEN" } as Record<string, string>)[currentStatus] ?? "IN_PROGRESS");
    setSupportNote("");
    setConfigKey(String(row.key ?? ""));
    setConfigValue(typeof row.value === "boolean" ? String(row.value) : String(row.value ?? ""));
    setConfigReason("");
    setErasureReason("");
    setUserReason("");
    setUserDisplayName(String(row.displayName ?? ""));
    setMemberEmail("");
    setMemberRole("VIEWER");
  }

  const overview = (payload.overview && typeof payload.overview === "object" ? payload.overview : payload) as Row;
  const overviewEntries = Object.entries(overview).filter(([, value]) => typeof value === "number" || typeof value === "string" || typeof value === "boolean");

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a", padding: "28px clamp(16px, 3vw, 36px)", fontFamily: "Arial, sans-serif" }}>
      <style>{`@media (max-width: 760px) { .dashboard-admin-layout { grid-template-columns: minmax(0, 1fr) !important; } .dashboard-admin-nav { position: static !important; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } .dashboard-admin-nav p, .dashboard-admin-nav a { grid-column: 1 / -1; } }`}</style>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, flexWrap: "wrap", marginBottom: 24 }}>
        <div>
          <p style={{ ...mutedStyle, letterSpacing: 1.5, fontWeight: 700, margin: 0 }}>AVERIDI DASHBOARD</p>
          <a href="/admin" style={{ ...mutedStyle, display: "inline-block", marginTop: 8 }}>← Averidi website admin</a>
          <h1 style={{ fontSize: 30, margin: "7px 0" }}>Administration</h1>
          <p style={{ ...mutedStyle, maxWidth: 720, margin: 0 }}>Manage Dashboard workspaces, users, operations, billing and support through Dashboard-owned administrative services.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a href="/dashboard/app/admin/billing" style={{ ...buttonStyle, textDecoration: "none", display: "inline-block" }}>Billing & plans</a>
          <button type="button" style={{ ...buttonStyle, background: "#fff", color: "#172554", border: "1px solid #cbd5e1" }} onClick={() => void load(active)} disabled={loading}>Refresh</button>
        </div>
      </header>

      <div className="dashboard-admin-layout" style={{ display: "grid", gridTemplateColumns: "minmax(190px, 230px) minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <nav className="dashboard-admin-nav" aria-label="Dashboard administration" style={{ ...panelStyle, padding: 10, position: "sticky", top: 16 }}>
          <p style={{ ...mutedStyle, fontWeight: 700, padding: "8px 10px", margin: 0 }}>ADMINISTRATION</p>
          {sections.map((section) => (
            <button key={section.id} type="button" onClick={() => setActive(section.id)} aria-current={active === section.id ? "page" : undefined}
              style={{ display: "block", width: "100%", textAlign: "left", border: 0, borderRadius: 8, padding: "10px 12px", margin: "2px 0", background: active === section.id ? "#e0e7ff" : "transparent", color: active === section.id ? "#1e3a8a" : "#334155", fontWeight: active === section.id ? 700 : 500, cursor: "pointer" }}>
              {section.label}
            </button>
          ))}
        </nav>

        <section style={{ minWidth: 0 }}>
          <div style={{ ...panelStyle, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div><h2 style={{ fontSize: 21, margin: "0 0 6px" }}>{current.label}</h2><p style={{ ...mutedStyle, margin: 0 }}>{current.description}</p></div>
              {loading ? <span style={mutedStyle}>Loading…</span> : null}
              {["users", "subscriptions"].includes(active) ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                <input aria-label="Search customers or subscriptions" placeholder="Search by customer, email, workspace or ID" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void load(active); }} style={{ flex: "1 1 260px", maxWidth: 460, padding: 10, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                {active === "subscriptions" ? <>
                  <select aria-label="Filter subscription status" value={subscriptionStatus} onChange={(event) => setSubscriptionStatus(event.target.value)} style={{ padding: 9, border: "1px solid #cbd5e1", borderRadius: 8 }}>
                    <option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="PAST_DUE">Past due</option><option value="CANCELED">Cancelled</option><option value="INACTIVE">Inactive</option>
                  </select>
                  <select aria-label="Filter billing provider" value={subscriptionProvider} onChange={(event) => setSubscriptionProvider(event.target.value)} style={{ padding: 9, border: "1px solid #cbd5e1", borderRadius: 8 }}>
                    <option value="ALL">All providers</option><option value="STRIPE">Stripe</option><option value="PAYPAL">PayPal</option><option value="MANUAL">Manual</option>
                  </select>
                </> : active === "users" ? <select aria-label="Filter customer account status" value={userStatus} onChange={(event) => setUserStatus(event.target.value)} style={{ padding: 9, border: "1px solid #cbd5e1", borderRadius: 8 }}>
                  <option value="ALL">All customers</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="UNVERIFIED">Unverified</option><option value="ERASURE_REQUESTED">Erasure requested</option>
                </select> : null}
                <button type="button" style={buttonStyle} onClick={() => void load(active)}>Search</button>
              </div> : null}
            </div>
            {error ? <p role="alert" style={{ color: "#b91c1c", marginBottom: 0 }}>{error}</p> : null}
            {notice ? <p role="status" style={{ color: "#166534", marginBottom: 0 }}>{notice}</p> : null}
          </div>

          {active === "overview" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
              {overviewEntries.map(([key, value]) => <article key={key} style={panelStyle}><p style={{ ...mutedStyle, margin: "0 0 8px" }}>{key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}</p><strong style={{ fontSize: 25 }}>{display(value)}</strong></article>)}
              {Array.isArray(overview.jobs) ? <article style={{ ...panelStyle, gridColumn: "1 / -1" }}><h3 style={{ marginTop: 0 }}>Job status</h3>{(overview.jobs as Row[]).map((item, index) => <span key={index} style={{ marginRight: 20 }}>{display(item.status)}: <b>{display(item.count)}</b></span>)}</article> : null}
              {Array.isArray(overview.subscriptions) ? <article style={{ ...panelStyle, gridColumn: "1 / -1" }}><h3 style={{ marginTop: 0 }}>Subscription status</h3>{(overview.subscriptions as Row[]).map((item, index) => <span key={index} style={{ marginRight: 20 }}>{display(item.status)}: <b>{display(item.count)}</b></span>)}</article> : null}
            </div>
          ) : active === "configuration" ? (
            <div style={panelStyle}>
              <h3 style={{ marginTop: 0 }}>Allowlisted settings</h3>
              <p style={mutedStyle}>Changes require a reason and are recorded in the Dashboard audit log. Secrets, authentication, release controls and integration credentials are not exposed.</p>
              {catalog.map((setting) => <button key={String(setting.key)} type="button" onClick={() => chooseRow(setting)} style={{ display: "flex", width: "100%", justifyContent: "space-between", gap: 14, padding: 13, border: "1px solid #e2e8f0", borderRadius: 9, background: configKey === setting.key ? "#eff6ff" : "#fff", marginTop: 8, textAlign: "left", cursor: "pointer" }}><span><b>{String(setting.key)}</b><br/><small style={mutedStyle}>{String(setting.description ?? "")}</small></span><b>{display(setting.value)}</b></button>)}
              {selected && selected.key ? <div style={{ marginTop: 18, paddingTop: 18, borderTop: "1px solid #e2e8f0" }}>
                <h4 style={{ margin: "0 0 10px" }}>Update {String(selected.key)}</h4>
                {typeof selected.value === "boolean" ? <select value={configValue} onChange={(event) => setConfigValue(event.target.value)}><option value="true">Enabled</option><option value="false">Disabled</option></select> : <input type="number" min="1" max="1000" value={configValue} onChange={(event) => setConfigValue(event.target.value)} />}
                <input aria-label="Reason for configuration change" placeholder="Reason (at least 8 characters)" value={configReason} onChange={(event) => setConfigReason(event.target.value)} style={{ display: "block", width: "100%", maxWidth: 520, padding: 10, marginTop: 10, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                <button type="button" disabled={loading || configReason.trim().length < 8} style={{ ...buttonStyle, marginTop: 10 }} onClick={() => void mutate("configuration", "PUT", { key: selected.key, value: typeof selected.value === "boolean" ? configValue === "true" : Number(configValue), reason: configReason, expectedUpdatedAt: selected.updatedAt ?? null })}>Save setting</button>
              </div> : null}
            </div>
          ) : (
            <div style={panelStyle}>
              {active === "workspaces" || active === "support" || active === "account-erasures" ? <p style={{ ...mutedStyle, marginTop: 0 }}>Select a record to inspect its details and available administrative actions.</p> : null}
              {items.length ? <div style={{ overflowX: "auto" }}>
                <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
                  <thead><tr>{Object.keys(items[0]).slice(0, 7).map((key) => <th key={key} scope="col" style={{ textAlign: "left", padding: "10px 9px", borderBottom: "1px solid #cbd5e1", color: "#475569", whiteSpace: "nowrap" }}>{key}</th>)}<th style={{ padding: 9, borderBottom: "1px solid #cbd5e1" }}> </th></tr></thead>
                  <tbody>{items.map((row, index) => <tr key={String(row.id ?? index)} onClick={() => chooseRow(row)} style={{ background: selected?.id === row.id ? "#eff6ff" : index % 2 ? "#f8fafc" : "#fff", cursor: "pointer" }}>
                    {Object.keys(items[0]).slice(0, 7).map((key) => <td key={key} style={{ padding: "11px 9px", borderBottom: "1px solid #f1f5f9", maxWidth: 260, overflowWrap: "anywhere" }}>{display(row[key])}</td>)}
                    <td style={{ padding: 9, borderBottom: "1px solid #f1f5f9", whiteSpace: "nowrap" }}>View</td>
                  </tr>)}</tbody>
                </table>
              </div> : <p style={mutedStyle}>No records returned for this section.</p>}
              {payload.nextCursor ? <button type="button" disabled={loading} style={{ ...buttonStyle, marginTop: 14 }} onClick={() => void load(active, String(payload.nextCursor))}>Load more</button> : null}

              {selected ? <div style={{ borderTop: "1px solid #e2e8f0", marginTop: 20, paddingTop: 18 }}>
                <h3 style={{ marginTop: 0 }}>Selected record</h3>
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#f8fafc", padding: 12, borderRadius: 8, fontSize: 12 }}>{JSON.stringify(selected, null, 2)}</pre>
                {active === "users" && selected.id ? <div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" style={buttonStyle} onClick={() => void openUserDetail()}>Load full customer profile</button>
                    <button type="button" style={{ ...buttonStyle, background: "#475569" }} onClick={() => void mutate("users/" + encodeURIComponent(String(selected.id)) + "/sessions", "POST", { reason: userReason })} disabled={loading || userReason.trim().length < 8}>Revoke all sessions</button>
                  </div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginTop: 12 }}>Customer display name
                    <input value={userDisplayName} onChange={(event) => setUserDisplayName(event.target.value)} style={{ display: "block", width: "100%", maxWidth: 420, padding: 10, marginTop: 6, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                  </label>
                  <button type="button" disabled={loading || userDisplayName.length > 120} style={{ ...buttonStyle, marginTop: 9 }} onClick={() => void mutate("users/" + encodeURIComponent(String(selected.id)), "PATCH", { displayName: userDisplayName.trim() || null })}>Save customer profile</button>
                  <textarea aria-label="Required reason for customer access action" placeholder="Reason required for suspend, restore or session revocation (at least 8 characters)" value={userReason} onChange={(event) => setUserReason(event.target.value)} style={{ display: "block", width: "100%", maxWidth: 560, minHeight: 68, padding: 10, marginTop: 12, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button type="button" disabled={loading || userReason.trim().length < 8 || selected.accountSuspended === true} style={{ ...buttonStyle, background: "#991b1b" }} onClick={() => { if (window.confirm("Suspend this Dashboard customer and revoke all active sessions?")) void mutate("users/" + encodeURIComponent(String(selected.id)) + "/access", "PUT", { accountSuspended: true, reason: userReason }); }}>Suspend account</button>
                    <button type="button" disabled={loading || userReason.trim().length < 8 || selected.accountSuspended !== true} style={{ ...buttonStyle, background: "#166534" }} onClick={() => void mutate("users/" + encodeURIComponent(String(selected.id)) + "/access", "PUT", { accountSuspended: false, reason: userReason })}>Restore account</button>
                  </div>
                  {detail ? <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#f8fafc", padding: 12, borderRadius: 8, fontSize: 12, marginTop: 12 }}>{JSON.stringify(detail, null, 2)}</pre> : null}
                </div> : null}
                {active === "subscriptions" && selected.workspaceId ? <div>
                  <h4>Subscription administration</h4>
                  <p style={mutedStyle}>Access holds are Dashboard-side controls. Provider plan changes are applied through Stripe or require PayPal customer approval; billing records are reconciled from provider state.</p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" style={buttonStyle} onClick={() => void openWorkspaceResource("subscription")}>Refresh subscription detail</button>
                    <button type="button" style={{ ...buttonStyle, background: "#991b1b" }} disabled={loading || selected.accessSuspended === true} onClick={() => { const reason = window.prompt("Reason for placing this workspace subscription on access hold (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.workspaceId)) + "/subscription/hold", "PUT", { accessSuspended: true, reason }); }}>Place access hold</button>
                    <button type="button" style={{ ...buttonStyle, background: "#166534" }} disabled={loading || selected.accessSuspended !== true} onClick={() => { const reason = window.prompt("Reason for restoring subscription access (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.workspaceId)) + "/subscription/hold", "PUT", { accessSuspended: false, reason }); }}>Restore access</button>
                    <button type="button" style={{ ...buttonStyle, background: "#475569" }} disabled={loading} onClick={() => { const reason = window.prompt("Reason for reconciling provider billing (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.workspaceId)) + "/billing/reconcile", "POST", { reason }); }}>Reconcile provider billing</button>
                    <button type="button" style={{ ...buttonStyle, background: "#e2e8f0", color: "#1e293b" }} onClick={() => void openWorkspaceResource("invoices")}>View invoices</button>
                    <button type="button" style={buttonStyle} disabled={loading} onClick={() => { const planCode = window.prompt("Enter the target Dashboard billing plan code:") ?? ""; if (!/^[A-Z][A-Z0-9_]{1,39}$/.test(planCode)) return; const reason = window.prompt("Reason for changing this subscription plan (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.workspaceId)) + "/subscription/plan-change", "POST", { planCode, reason }); }}>Change plan</button>
                    {((selected.workspace as Row | undefined)?.billingBinding as Row | undefined) ? <button type="button" style={{ ...buttonStyle, background: "#e2e8f0", color: "#1e293b" }} disabled={loading || ((selected.workspace as Row).billingBinding as Row).cancelAtPeriodEnd === true} onClick={() => { const reason = window.prompt("Reason for scheduling cancellation (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.workspaceId)) + "/subscription/cancel", "POST", { reason }); }}>Schedule cancellation</button> : null}
                  </div>
                  {detail && typeof detail.approvalUrl === "string" ? <p><a href={String(detail.approvalUrl)} target="_blank" rel="noreferrer">Open PayPal customer approval page</a></p> : null}
                  {detail ? <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#f8fafc", padding: 12, borderRadius: 8, fontSize: 12, marginTop: 12 }}>{JSON.stringify(detail, null, 2)}</pre> : null}
                </div> : null}
                {active === "workspaces" && selected.id ? <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600 }}>Workspace name<input value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} style={{ display: "block", width: "100%", maxWidth: 420, padding: 10, marginTop: 6, border: "1px solid #cbd5e1", borderRadius: 8 }} /></label>
                  <button type="button" disabled={loading || workspaceName.trim().length < 2} style={{ ...buttonStyle, marginTop: 10 }} onClick={() => void mutate("workspaces/" + encodeURIComponent(String(selected.id)), "PATCH", { name: workspaceName })}>Rename workspace</button>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>{["usage", "subscription", "billing", "invoices"].map((resource) => <button key={resource} type="button" style={{ ...buttonStyle, background: "#e2e8f0", color: "#1e293b" }} onClick={() => void openWorkspaceResource(resource)}>{resource}</button>)}</div>
                  <button type="button" style={{ ...buttonStyle, marginTop: 10 }} onClick={() => void openWorkspaceResource("members")}>Manage workspace members</button>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                    <input aria-label="Existing Dashboard customer email to add" type="email" placeholder="Existing Dashboard customer email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} style={{ flex: "1 1 220px", maxWidth: 360, padding: 10, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                    <select aria-label="New workspace member role" value={memberRole} onChange={(event) => setMemberRole(event.target.value)} style={{ padding: 9, border: "1px solid #cbd5e1", borderRadius: 8 }}>
                      <option value="VIEWER">Viewer</option><option value="EDITOR">Editor</option><option value="ADMINISTRATOR">Administrator</option><option value="OWNER">Owner</option>
                    </select>
                    <button type="button" disabled={loading || !memberEmail.includes("@")} style={buttonStyle} onClick={() => { const reason = window.prompt("Reason for adding this member (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.id)) + "/members", "POST", { email: memberEmail, role: memberRole, reason }); }}>Add member</button>
                  </div>
                  {detail && Array.isArray(detail.members) ? <div style={{ marginTop: 12, overflowX: "auto" }}>
                    <h4>Workspace members</h4>
                    <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}><thead><tr><th style={{ textAlign: "left", padding: 8 }}>Customer</th><th style={{ textAlign: "left", padding: 8 }}>Role</th><th style={{ textAlign: "left", padding: 8 }}>Actions</th></tr></thead>
                      <tbody>{(detail.members as Row[]).map((member) => <tr key={String(member.id)}><td style={{ padding: 8 }}>{String((member.user as Row | undefined)?.email ?? member.userId ?? "")}</td><td style={{ padding: 8 }}>{String(member.role)}</td><td style={{ padding: 8, display: "flex", gap: 6 }}>
                        <button type="button" style={buttonStyle} onClick={() => { const role = window.prompt("Set role: OWNER, ADMINISTRATOR, EDITOR or VIEWER", String(member.role)); if (!role || !["OWNER", "ADMINISTRATOR", "EDITOR", "VIEWER"].includes(role)) return; const reason = window.prompt("Reason for changing this role (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.id)) + "/members/" + encodeURIComponent(String(member.id)), "PUT", { role, reason }); }}>Change role</button>
                        <button type="button" style={{ ...buttonStyle, background: "#991b1b" }} onClick={() => { if (!window.confirm("Remove this member from the workspace?")) return; const reason = window.prompt("Reason for removing this member (minimum 8 characters):") ?? ""; if (reason.trim().length >= 8) void mutate("workspaces/" + encodeURIComponent(String(selected.id)) + "/members/" + encodeURIComponent(String(member.id)), "DELETE", { reason }); }}>Remove</button>
                      </td></tr>)}</tbody>
                    </table>
                  </div> : null}
                  {detail ? <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#f8fafc", padding: 12, borderRadius: 8, fontSize: 12, marginTop: 12 }}>{JSON.stringify(detail, null, 2)}</pre> : null}
                </div> : null}
                {active === "support" && selected.id ? <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600 }}>New status<select value={supportStatus} onChange={(event) => setSupportStatus(event.target.value)} style={{ display: "block", padding: 9, marginTop: 6 }}>{(({ OPEN: ["IN_PROGRESS", "CLOSED"], IN_PROGRESS: ["RESOLVED", "CLOSED"], RESOLVED: ["OPEN", "CLOSED"], CLOSED: ["OPEN"] } as Record<string, string[]>)[String(selected.status)] ?? ["IN_PROGRESS"]).map((status) => <option key={status}>{status}</option>)}</select></label>
                  <textarea aria-label="Support action note" placeholder="Required audit note (at least 8 characters)" value={supportNote} onChange={(event) => setSupportNote(event.target.value)} style={{ display: "block", width: "100%", minHeight: 80, padding: 10, marginTop: 10, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                  <button type="button" disabled={loading || supportNote.trim().length < 8 || !selected.updatedAt} style={{ ...buttonStyle, marginTop: 10 }} onClick={() => void mutate("support/" + encodeURIComponent(String(selected.id)), "PATCH", { status: supportStatus, expectedUpdatedAt: selected.updatedAt, note: supportNote })}>Save support status</button>
                </div> : null}
                {active === "account-erasures" && selected.id ? <div>
                  <input aria-label="Billing reconciliation reason" placeholder="Reason (at least 8 characters)" value={erasureReason} onChange={(event) => setErasureReason(event.target.value)} style={{ width: "100%", maxWidth: 520, padding: 10, border: "1px solid #cbd5e1", borderRadius: 8 }} />
                  <button type="button" disabled={loading || erasureReason.trim().length < 8} style={{ ...buttonStyle, display: "block", marginTop: 10 }} onClick={() => { if (window.confirm("Reconcile billing for this account-erasure request?")) void mutate("account-erasures/" + encodeURIComponent(String(selected.id)), "POST", { action: "RECONCILE_BILLING", reason: erasureReason }); }}>Reconcile billing</button>
                </div> : null}
              </div> : null}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
