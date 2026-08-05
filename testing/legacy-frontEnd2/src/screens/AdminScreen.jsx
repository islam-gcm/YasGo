import { useEffect, useState } from "react";
import { Activity, ArrowRight, BadgeCheck, Box, FileSearch, RefreshCw, Search, ShieldAlert, ShieldCheck, Truck, UserRound, Users, X } from "lucide-react";
import { apiFetch } from "../lib/api";
import { date, idOf, items, money, title } from "../lib/format";
import { Badge, Button, Empty, Field, Loading, RouteLine, Sheet } from "../components/UI";

export default function AdminScreen({ notify }) {
  const [tab, setTab] = useState("applications");
  const [applications, setApplications] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState({ id: "", status: "approved", note: "Documents verified." });
  const [accountAction, setAccountAction] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true); setError("");
    const results = await Promise.allSettled([apiFetch("/admin/driver-applications?limit=100"), apiFetch("/admin/accounts?limit=100"), apiFetch("/admin/deliveries?limit=100"), apiFetch("/admin/audit-logs?limit=100")]);
    if (results[0].status === "fulfilled") setApplications(items(results[0].value));
    if (results[1].status === "fulfilled") setAccounts(items(results[1].value));
    if (results[2].status === "fulfilled") setDeliveries(items(results[2].value));
    if (results[3].status === "fulfilled") setAudits(items(results[3].value));
    const rejected = results.find((result) => result.status === "rejected"); if (rejected) setError(rejected.reason.message);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function submitDecision(event) {
    event.preventDefault(); setBusy(true);
    try { await apiFetch(`/admin/driver-applications/${decision.id}`, { method: "PATCH", body: { status: decision.status, decisionNote: decision.note } }); notify(`Driver ${decision.status}`); setDecision({ id: "", status: "approved", note: "Documents verified." }); await load(); }
    catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  async function changeAccount() {
    setBusy(true);
    try { const status = accountAction.status === "blocked" ? "active" : "blocked"; await apiFetch(`/admin/accounts/${idOf(accountAction)}`, { method: "PATCH", body: { status, reason: status === "blocked" ? "Administrative suspension." : "Account restored after review." } }); notify(`Account ${status}`); setAccountAction(null); await load(); }
    catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  const current = { applications, accounts, deliveries, audits }[tab];
  return <div className="screen admin-screen">
    <header className="screen-heading"><div><span className="kicker">Operations centre</span><h1>YasGo control</h1><p>Protect the marketplace and keep every route accountable.</p></div><Button variant="soft" onClick={load}><RefreshCw size={17}/> Refresh data</Button></header>
    <section className="admin-metrics"><div><span><FileSearch size={21}/></span><p><small>Pending approvals</small><strong>{applications.filter((item) => item.status === "pending").length}</strong></p></div><div><span><Users size={21}/></span><p><small>Active accounts</small><strong>{accounts.filter((item) => item.status === "active").length}</strong></p></div><div><span><Truck size={21}/></span><p><small>Live deliveries</small><strong>{deliveries.filter((item) => !["delivered", "cancelled"].includes(item.status)).length}</strong></p></div><div><span><Activity size={21}/></span><p><small>Audit events</small><strong>{audits.length}</strong></p></div></section>
    <div className="admin-tabs"><button className={tab === "applications" ? "active" : ""} onClick={() => setTab("applications")}>Approvals <b>{applications.length}</b></button><button className={tab === "accounts" ? "active" : ""} onClick={() => setTab("accounts")}>Accounts <b>{accounts.length}</b></button><button className={tab === "deliveries" ? "active" : ""} onClick={() => setTab("deliveries")}>Deliveries <b>{deliveries.length}</b></button><button className={tab === "audits" ? "active" : ""} onClick={() => setTab("audits")}>Audit trail <b>{audits.length}</b></button></div>
    {error ? <div className="alert alert--error">{error}</div> : null}
    {loading ? <Loading rows={5}/> : current.length === 0 ? <Empty icon={ShieldCheck} title={`No ${tab} found`} text="New records will appear here automatically."/> : tab === "applications" ? <div className="admin-list">{applications.map((item) => <article key={idOf(item)}><header><span className="admin-avatar"><Truck size={20}/></span><div><strong>{item.driver?.fullName || "Driver application"}</strong><small>{item.driver?.email} · {item.vehicle?.make} {item.vehicle?.model}</small></div><Badge value={item.status}/></header><div className="admin-meta"><span><small>Capacity</small><strong>{item.vehicle?.capacityKg || "—"} kg</strong></span><span><small>Submitted</small><strong>{date(item.submittedAt || item.createdAt, true)}</strong></span></div>{item.status === "pending" ? <footer><Button size="sm" variant="danger-soft" onClick={() => setDecision({ id: idOf(item), status: "rejected", note: "Documents require correction." })}><X size={15}/> Reject</Button><Button size="sm" onClick={() => setDecision({ id: idOf(item), status: "approved", note: "Documents verified." })}><BadgeCheck size={15}/> Approve</Button></footer> : null}</article>)}</div> : tab === "accounts" ? <div className="admin-list">{accounts.map((item) => <article key={idOf(item)}><header><span className="admin-avatar"><UserRound size={20}/></span><div><strong>{item.fullName}</strong><small>{item.email} · {title(item.role)}</small></div><Badge value={item.status}/></header><footer><span>Joined {date(item.createdAt)}</span><Button size="sm" variant={item.status === "blocked" ? "soft" : "danger-soft"} onClick={() => setAccountAction(item)}>{item.status === "blocked" ? "Restore" : "Block"}</Button></footer></article>)}</div> : tab === "deliveries" ? <div className="admin-list">{deliveries.map((item) => <article key={idOf(item)}><header><span className="admin-avatar"><Box size={20}/></span><div><strong>{item.request?.productDescription || "Merchandise delivery"}</strong><small>{item.sender?.fullName} → {item.driver?.fullName}</small></div><Badge value={item.status}/></header><RouteLine from={item.request?.pickup} to={item.request?.destination} compact/><footer><span>{date(item.createdAt, true)}</span><strong>{money(item.acceptedOffer?.amountDA)}</strong></footer></article>)}</div> : <div className="audit-list">{audits.map((item) => <article key={idOf(item)}><span><ShieldAlert size={18}/></span><div><strong>{title(item.action)}</strong><p>{item.actor?.fullName || "System"} · {item.targetModel} {item.targetId ? `#${String(item.targetId).slice(-6)}` : ""}</p></div><time>{date(item.createdAt, true)}</time></article>)}</div>}

    {decision.id ? <Sheet title={decision.status === "approved" ? "Approve this driver?" : "Reject this application?"} subtitle="This decision is recorded in the audit trail." onClose={() => setDecision({ ...decision, id: "" })}><form className="sheet-form" onSubmit={submitDecision}><Field label="Decision note"><textarea autoFocus required rows="4" minLength="2" maxLength="1000" value={decision.note} onChange={(e) => setDecision({ ...decision, note: e.target.value })}/></Field><Button variant={decision.status === "approved" ? "primary" : "danger"} size="lg" loading={busy}>{decision.status === "approved" ? "Approve driver" : "Reject application"}<ArrowRight size={18}/></Button></form></Sheet> : null}
    {accountAction ? <Sheet title={accountAction.status === "blocked" ? "Restore this account?" : "Block this account?"} subtitle={accountAction.fullName} onClose={() => setAccountAction(null)}><p className="confirm-copy">{accountAction.status === "blocked" ? "The person will regain access to YasGo." : "The person will lose access until an administrator restores the account."}</p><Button className="full-width" size="lg" variant={accountAction.status === "blocked" ? "primary" : "danger"} loading={busy} onClick={changeAccount}>{accountAction.status === "blocked" ? "Restore account" : "Block account"}</Button></Sheet> : null}
  </div>;
}
