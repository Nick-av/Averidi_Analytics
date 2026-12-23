"use client";
import { useEffect, useState } from "react";

type Ticket = {
  id: string;
  requesterName: string | null;
  requesterEmail: string | null;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
  order: { id: string; number: number } | null;
};

export default function AdminSupport() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/admin/support", { cache: "no-store" });
    if (!response.ok) { setMessage("Unable to load support requests."); return; }
    setTickets(await response.json());
  }

  useEffect(() => { const timer=window.setTimeout(()=>{void load()},0);return()=>window.clearTimeout(timer); }, []);

  async function markRead(id:string) {
    const response=await fetch("/api/admin/support/read",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({supportTicketId:id})});
    if(!response.ok)return;
    const data=await response.json();
    if(typeof data.unread==="number")window.dispatchEvent(new CustomEvent("averidi:admin-notifications",{detail:{unread:data.unread}}));
  }

  async function update(id: string, status: string) {
    const response = await fetch("/api/admin/support", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (!response.ok) { setMessage("Unable to update support request."); return; }
    await markRead(id);
    setMessage("Support request updated.");
    await load();
  }

  return <main className="shell">
    <div className="card">
      <p className="eyebrow">ADMIN · SUPPORT</p>
      <h1>Support requests</h1>
      <p className="muted">Review customer and public support requests, keep the reply address visible, and close the request when it is resolved.</p>
      {message && <p>{message}</p>}
      <div className="admin-list">
        {tickets.map((ticket) => <article className="card" key={ticket.id}>
          <p className="eyebrow">{ticket.status} · {new Date(ticket.createdAt).toLocaleString()}</p>
          <h2>{ticket.subject}</h2>
          <p><strong>{ticket.requesterName || ticket.user?.name || "Customer"}</strong> · {ticket.requesterEmail || ticket.user?.email || "No email recorded"}</p>
          {ticket.order && <p>Order #{ticket.order.number}</p>}
          <p>{ticket.body}</p>
          <div className="cta-row">
            {ticket.status !== "IN_PROGRESS" && <button className="button secondary" onClick={() => void update(ticket.id, "IN_PROGRESS")}>Mark in progress</button>}
            {ticket.status !== "RESOLVED" && <button className="button" onClick={() => void update(ticket.id, "RESOLVED")}>Mark resolved</button>}
            {ticket.status !== "CLOSED" && <button className="button secondary" onClick={() => void update(ticket.id, "CLOSED")}>Close</button>}
          </div>
        </article>)}
        {!tickets.length && <p className="muted">No support requests yet.</p>}
      </div>
    </div>
  </main>;
}
