import { AnimatePresence } from "framer-motion";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { NegotiationProvider } from "./components/NegotiationWorkspace";
import RealtimeServices from "./components/RealtimeServices";
import { ToastProvider } from "./components/ui";
import { useAuth } from "./state/AuthContext";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const RequestsPage = lazy(() => import("./pages/RequestsPage"));
const TripsPage = lazy(() => import("./pages/TripsPage"));
const OffersPage = lazy(() => import("./pages/OffersPage"));
const DeliveriesPage = lazy(() => import("./pages/DeliveriesPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const ApplicationsPage = lazy(() =>
  import("./pages/AdminPages").then((module) => ({
    default: module.ApplicationsPage,
  })),
);
const AccountsPage = lazy(() =>
  import("./pages/AdminPages").then((module) => ({
    default: module.AccountsPage,
  })),
);
const AuditLogsPage = lazy(() =>
  import("./pages/AdminPages").then((module) => ({
    default: module.AuditLogsPage,
  })),
);

function PageLoader() {
  return (
    <div className="app-loader" role="status" aria-live="polite">
      <img src="/yasgo-truck-logo.png" alt="" />
      <span />
      <p>Loading YasGo…</p>
    </div>
  );
}

function Protected({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: string[];
}) {
  const { account, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!account) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(account.role))
    return <Navigate to="/app" replace />;
  return <AppShell>{children}</AppShell>;
}

function Guest({ children }: { children: React.ReactNode }) {
  const { account, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (account) return <Navigate to="/app" replace />;
  return children;
}

export default function App() {
  const location = useLocation();
  return (
    <ToastProvider>
      <NegotiationProvider>
        <RealtimeServices />
        <Suspense fallback={<PageLoader />}>
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
              <Route
                path="/"
                element={
                  <Guest>
                    <LandingPage />
                  </Guest>
                }
              />
              <Route
                path="/login"
                element={
                  <Guest>
                    <AuthPage mode="login" />
                  </Guest>
                }
              />
              <Route
                path="/register"
                element={
                  <Guest>
                    <AuthPage mode="register" />
                  </Guest>
                }
              />
              <Route
                path="/forgot-password"
                element={
                  <Guest>
                    <ForgotPasswordPage />
                  </Guest>
                }
              />
              <Route
                path="/reset-password"
                element={
                  <Guest>
                    <ResetPasswordPage />
                  </Guest>
                }
              />
              <Route
                path="/app"
                element={
                  <Protected>
                    <DashboardPage />
                  </Protected>
                }
              />
              <Route
                path="/app/requests"
                element={
                  <Protected roles={["user"]}>
                    <RequestsPage />
                  </Protected>
                }
              />
              <Route
                path="/app/trips"
                element={
                  <Protected roles={["driver"]}>
                    <TripsPage />
                  </Protected>
                }
              />
              <Route
                path="/app/offers"
                element={
                  <Protected roles={["user", "driver"]}>
                    <OffersPage />
                  </Protected>
                }
              />
              <Route
                path="/app/deliveries"
                element={
                  <Protected>
                    <DeliveriesPage />
                  </Protected>
                }
              />
              <Route
                path="/app/profile"
                element={
                  <Protected>
                    <ProfilePage />
                  </Protected>
                }
              />
              <Route
                path="/app/applications"
                element={
                  <Protected roles={["admin"]}>
                    <ApplicationsPage />
                  </Protected>
                }
              />
              <Route
                path="/app/accounts"
                element={
                  <Protected roles={["admin"]}>
                    <AccountsPage />
                  </Protected>
                }
              />
              <Route
                path="/app/audit"
                element={
                  <Protected roles={["admin"]}>
                    <AuditLogsPage />
                  </Protected>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AnimatePresence>
        </Suspense>
      </NegotiationProvider>
    </ToastProvider>
  );
}
