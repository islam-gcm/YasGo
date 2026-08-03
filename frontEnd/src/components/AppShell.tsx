import {
  Activity,
  Bell,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  MessageCircleMore,
  Route,
  UserRound,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../state/AuthContext";
import { AvatarContent } from "./Avatar";
import { Button } from "./ui";
import { useNegotiation } from "./NegotiationWorkspace";

const roleLinks = {
  user: [
    ["/app", "Home", LayoutDashboard],
    ["/app/requests", "Requests", Boxes],
    ["/app/offers", "Offers", MessageCircleMore],
    ["/app/deliveries", "Activity", MapPinned],
  ],
  driver: [
    ["/app", "Home", LayoutDashboard],
    ["/app/trips", "Trips", Route],
    ["/app/offers", "Offers", MessageCircleMore],
    ["/app/deliveries", "Activity", MapPinned],
  ],
  admin: [
    ["/app", "Overview", LayoutDashboard],
    ["/app/applications", "Applications", ClipboardList],
    ["/app/accounts", "Accounts", UserRound],
    ["/app/deliveries", "Deliveries", MapPinned],
    ["/app/audit", "Audit", Activity],
  ],
} as const;

function AccountAvatar({
  name,
  avatarUrl,
}: {
  name: string;
  avatarUrl?: string | null;
}) {
  return (
    <span className="avatar">
      <AvatarContent name={name} avatarUrl={avatarUrl} />
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { account, logout } = useAuth();
  const { openNegotiation, pendingCount } = useNegotiation();
  const [menu, setMenu] = useState(false);
  const reduceMotion = useReducedMotion();
  if (!account) return null;

  const links = roleLinks[account.role];
  const allLinks = [...links, ["/app/profile", "Profile", UserRound] as const];
  const notificationPath = "/app/applications";
  const nav = (
    <>
      {allLinks.map(([to, label, Icon]) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/app"}
          onClick={(event) => {
            if (to === "/app/offers") {
              event.preventDefault();
              openNegotiation();
            }
            setMenu(false);
          }}
        >
          <Icon size={21} />
          <span>{label}</span>
        </NavLink>
      ))}
    </>
  );

  return (
    <div className="app-shell">
      <div className="app-ambient" aria-hidden="true">
        <i />
        <i />
      </div>
      <aside className="sidebar glass-panel">
        <NavLink to="/app" className="brand brand--truck">
          <img src="/yasgo-truck-logo.png" alt="YasGo" />
        </NavLink>
        <nav>{nav}</nav>
        <div className="sidebar__profile">
          <AccountAvatar
            name={account.fullName}
            avatarUrl={account.avatarUrl}
          />
          <div>
            <strong>{account.fullName}</strong>
            <small>{account.role}</small>
          </div>
          <button onClick={logout} aria-label="Log out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <header className="mobile-head glass-panel">
        <button onClick={() => setMenu(true)} aria-label="Open navigation">
          <Menu />
        </button>
        <NavLink to="/app" className="mobile-brand">
          <img src="/yasgo-truck-logo.png" alt="YasGo" />
        </NavLink>
        {account.role === "admin" ? (
          <NavLink
            className="mobile-notification"
            to={notificationPath}
            aria-label="Open notifications"
          >
            <Bell />
            <i />
          </NavLink>
        ) : (
          <button
            className="mobile-notification"
            onClick={() => openNegotiation()}
            aria-label="Open offers"
          >
            <Bell />
            {pendingCount > 0 && <b>{pendingCount}</b>}
          </button>
        )}
      </header>

      <AnimatePresence>
        {menu && (
          <motion.div
            className="drawer-backdrop"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenu(false)}
          >
            <motion.aside
              className="drawer"
              initial={reduceMotion ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="drawer__top">
                <img src="/yasgo-truck-logo.png" alt="YasGo" />
                <button
                  onClick={() => setMenu(false)}
                  aria-label="Close navigation"
                >
                  <X />
                </button>
              </div>
              <div className="drawer__identity">
                <AccountAvatar
                  name={account.fullName}
                  avatarUrl={account.avatarUrl}
                />
                <div>
                  <strong>{account.fullName}</strong>
                  <small>{account.role} account</small>
                </div>
              </div>
              <nav>{nav}</nav>
              <Button
                variant="secondary"
                icon={<LogOut size={18} />}
                onClick={logout}
              >
                Log out
              </Button>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="app-content">{children}</div>

      {account.role !== "admin" && (
        <button
          className="negotiation-launcher"
          onClick={() => openNegotiation()}
          aria-label="Open offers and counteroffers"
        >
          <MessageCircleMore />
          <span>Offers</span>
          {pendingCount > 0 && <b>{pendingCount}</b>}
        </button>
      )}

      <nav className="bottom-nav glass-panel" aria-label="Primary navigation">
        {allLinks.slice(0, 5).map(([to, label, Icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/app"}
            onClick={(event) => {
              if (to === "/app/offers") {
                event.preventDefault();
                openNegotiation();
              }
            }}
          >
            <span>
              <Icon size={21} />
            </span>
            <small>{label}</small>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
