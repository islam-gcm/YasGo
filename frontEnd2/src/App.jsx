import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { LoaderCircle } from "lucide-react";
import { io } from "socket.io-client";
import { logoUrl } from "./assets";
import AppShell from "./components/AppShell";
import LiveLocationPublisher from "./components/LiveLocationPublisher";
import {
  apiFetch,
  getAccessToken,
  refreshSession,
  setAccessToken,
} from "./lib/api";
import AuthScreen from "./screens/AuthScreen";

const HomeScreen = lazy(() => import("./screens/HomeScreen"));
const SendScreen = lazy(() => import("./screens/SendScreen"));
const DriveScreen = lazy(() => import("./screens/DriveScreen"));
const ActivityScreen = lazy(() => import("./screens/ActivityScreen"));
const ProfileScreen = lazy(() => import("./screens/ProfileScreen"));
const AdminScreen = lazy(() => import("./screens/AdminScreen"));

export default function App() {
  const [account, setAccount] = useState(null);
  const [ready, setReady] = useState(false);
  const [health, setHealth] = useState("checking");
  const [page, setPage] = useState("home");
  const [toast, setToast] = useState(null);
  const [unread, setUnread] = useState(0);
  const timerRef = useRef(null);

  const notify = useCallback((message, tone = "default") => {
    window.clearTimeout(timerRef.current);
    setToast({ message, tone });
    timerRef.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  const refreshAccount = useCallback(async () => {
    const payload = await apiFetch("/auth/me");
    setAccount(payload.data.account);
    return payload.data.account;
  }, []);

  useEffect(() => {
    apiFetch("/health", { retry: false })
      .then(() => setHealth("online"))
      .catch(() => setHealth("offline"));
    refreshSession()
      .then(refreshAccount)
      .catch(() => setAccessToken(null))
      .finally(() => setReady(true));
    return () => window.clearTimeout(timerRef.current);
  }, [refreshAccount]);

  useEffect(() => {
    if (!account || !getAccessToken()) return undefined;
    const socket = io(
      import.meta.env.VITE_SOCKET_URL || window.location.origin,
      {
        auth: { token: getAccessToken() },
        transports: ["websocket", "polling"],
      },
    );
    const eventLabels = {
      "offer.created": "A driver sent you a new offer",
      "offer.countered": "You received a counteroffer",
      "offer.updated": "An offer was updated",
      "delivery.created": "A new delivery is ready",
      "delivery.status.updated": "Your delivery status changed",
      "delivery.location.updated": "The driver shared a live location",
      "request.match.created": "New cargo matches your route",
      "request.cancelled": "A cargo request is no longer available",
      "review.created": "You received a new review",
    };
    const handlers = Object.entries(eventLabels).map(([event, label]) => {
      const handler = (payload) => {
        window.dispatchEvent(
          new CustomEvent(`yasgo:${event}`, { detail: payload }),
        );
        if (["delivery.created", "delivery.status.updated"].includes(event)) {
          window.dispatchEvent(
            new CustomEvent("yasgo:delivery-state-changed", {
              detail: payload,
            }),
          );
        }
        setUnread((count) => count + 1);
        notify(label);
      };
      socket.on(event, handler);
      return [event, handler];
    });
    const arrivalHandler = (payload) =>
      window.dispatchEvent(
        new CustomEvent("yasgo:delivery.arrival-eligibility.updated", {
          detail: payload,
        }),
      );
    socket.on("delivery.arrival-eligibility.updated", arrivalHandler);
    socket.on("connect_error", () => {});
    return () => {
      handlers.forEach(([event, handler]) => socket.off(event, handler));
      socket.off("delivery.arrival-eligibility.updated", arrivalHandler);
      socket.disconnect();
    };
  }, [account?.id, notify]);

  async function login(credentials) {
    const payload = await apiFetch("/auth/login", {
      method: "POST",
      body: credentials,
      retry: false,
    });
    setAccessToken(payload.data.accessToken);
    setAccount(payload.data.account);
    setPage("home");
    setUnread(0);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }
  const register = (details) =>
    apiFetch("/auth/register", { method: "POST", body: details, retry: false });
  async function logout() {
    try {
      await apiFetch("/auth/logout", { method: "POST", retry: false });
    } catch {
      /* the local session still ends */
    }
    setAccessToken(null);
    setAccount(null);
    setPage("home");
    setUnread(0);
  }
  function navigate(nextPage) {
    setPage(nextPage);
    if (nextPage === "activity") setUnread(0);
  }

  if (!ready)
    return (
      <div className="boot">
        <div className="boot__mark">
          <img src={logoUrl} alt="YasGo" />
          <span>
            <LoaderCircle className="spin" size={18} />
          </span>
        </div>
        <p>Preparing your route…</p>
      </div>
    );
  if (!account)
    return <AuthScreen onLogin={login} onRegister={register} health={health} />;

  const screens = {
    home: (
      <HomeScreen
        account={account}
        onNavigate={navigate}
        onAccountChange={setAccount}
        notify={notify}
      />
    ),
    send: <SendScreen account={account} notify={notify} />,
    drive: (
      <DriveScreen
        account={account}
        refreshAccount={refreshAccount}
        notify={notify}
        onNavigate={navigate}
      />
    ),
    activity: <ActivityScreen account={account} notify={notify} />,
    profile: (
      <ProfileScreen
        account={account}
        refreshAccount={refreshAccount}
        onNavigate={navigate}
        onLogout={logout}
        notify={notify}
      />
    ),
    admin: <AdminScreen notify={notify} />,
  };

  return (
    <>
      <AppShell
        account={account}
        page={page}
        onNavigate={navigate}
        onLogout={logout}
        health={health}
        unread={unread}
      >
        <Suspense
          fallback={
            <div className="screen">
              <div className="boot boot--inline">
                <LoaderCircle className="spin" size={24} />
                <p>Loading your workspace…</p>
              </div>
            </div>
          }
        >
          {screens[page] || screens.home}
        </Suspense>
      </AppShell>
      <LiveLocationPublisher account={account} notify={notify} />
      {toast ? (
        <div className={`toast toast--${toast.tone}`} role="status">
          <span />
          {toast.message}
        </div>
      ) : null}
    </>
  );
}
