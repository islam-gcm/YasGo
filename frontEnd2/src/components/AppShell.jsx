import { Activity, Bell, Box, Home, LogOut, Menu, Send, ShieldCheck, Truck, UserRound, X } from "lucide-react";
import { useState } from "react";
import { logoUrl } from "../assets";
import { resolveApiAssetUrl } from "../lib/api";
import { initials, title } from "../lib/format";

const navIcons = { home: Home, send: Send, drive: Truck, activity: Activity, admin: ShieldCheck, profile: UserRound };

export default function AppShell({ account, page, onNavigate, onLogout, health, unread = 0, children }) {
  const [menu, setMenu] = useState(false);
  const avatarUrl = resolveApiAssetUrl(account.avatarUrl);
  const nav = [
    { id: "home", label: "Home" },
    ...(account.role === "user" ? [{ id: "send", label: "Send" }] : []),
    ...(account.role === "driver" ? [{ id: "drive", label: "Drive" }] : []),
    { id: "activity", label: "Activity" },
    ...(account.role === "admin" ? [{ id: "admin", label: "Admin" }] : []),
    { id: "profile", label: "Profile" },
  ];
  const currentPageLabel = nav.find((item) => item.id === page)?.label || "YasGo";
  const select = (id) => { onNavigate(id); setMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return <div className="app-frame">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <aside className={`side-nav ${menu ? "side-nav--open" : ""}`}>
      <header><img src={logoUrl} alt="YasGo"/><button className="side-nav__close" onClick={() => setMenu(false)} aria-label="Close menu"><X size={21}/></button></header>
      <div className="side-profile"><span className="nav-avatar">{initials(account.fullName)}{avatarUrl ? <img key={avatarUrl} src={avatarUrl} alt=""/> : null}</span><p><strong>{account.fullName}</strong><small>{title(account.role)} account</small></p><i className={`health-light health-light--${health}`} aria-label={`API ${health}`} title={`API ${health}`}/></div>
      <nav aria-label="Primary navigation">{nav.map(({ id, label }) => { const Icon = navIcons[id]; return <button aria-current={page === id ? "page" : undefined} className={page === id ? "active" : ""} onClick={() => select(id)} key={id}><Icon size={20}/><span>{label}</span>{id === "activity" && unread ? <b aria-label={`${unread} unread updates`}>{unread}</b> : null}</button>; })}</nav>
      <footer><button onClick={onLogout}><LogOut size={19}/> Sign out</button><p>One route. Less waste.<br/>More things moving.</p></footer>
    </aside>
    {menu ? <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMenu(false)}/> : null}

    <main className="app-main" id="main-content">
      <header className="mobile-topbar"><button onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={22}/></button><div className="mobile-topbar__brand"><img src={logoUrl} alt=""/><span>{currentPageLabel}</span></div><button className="notification-button" onClick={() => select("activity")} aria-label={unread ? `Open activity, ${unread} unread updates` : "Open activity"}><Bell size={20}/>{unread ? <span/> : null}</button></header>
      {children}
    </main>

    <nav className="bottom-nav" aria-label="Mobile navigation">{nav.slice(0, 4).map(({ id, label }) => { const Icon = navIcons[id]; return <button aria-current={page === id ? "page" : undefined} className={page === id ? "active" : ""} onClick={() => select(id)} key={id}><span>{id === "profile" && avatarUrl ? <img className="bottom-nav__avatar" key={avatarUrl} src={avatarUrl} alt=""/> : <Icon size={21} />}{id === "activity" && unread ? <i/> : null}</span><small>{label}</small></button>; })}</nav>
  </div>;
}
