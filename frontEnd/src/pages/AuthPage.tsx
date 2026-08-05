import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Phone,
  Truck,
  UserRound,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { RouteArt } from "../components/RouteArt";
import { Button, Field, Page, useToast } from "../components/ui";
import {
  apiErrorMessage,
  apiFieldErrors,
  clearFieldError,
  type FieldErrors,
} from "../lib/api";
import { useAuth } from "../state/AuthContext";

function normalizeAlgerianNationalPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return (digits.startsWith("213") ? digits.slice(3) : digits).slice(0, 9);
}

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const roleDefault = useMemo(
    () =>
      new URLSearchParams(location.search).get("role") === "driver"
        ? "driver"
        : "user",
    [location.search],
  );
  const [role, setRole] = useState<"user" | "driver">(roleDefault);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const clearError = (field: string) =>
    setFieldErrors((current) => clearFieldError(current, field));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFieldErrors({});
    const data = new FormData(event.currentTarget);
    try {
      if (mode === "login")
        await login({
          email: String(data.get("email")),
          password: String(data.get("password")),
        });
      else
        await register({
          fullName: String(data.get("fullName")),
          phone: `+213${normalizeAlgerianNationalPhone(String(data.get("phone")))}`,
          email: String(data.get("email")),
          password: String(data.get("password")),
          accountType: role,
        });
      toast(
        mode === "login"
          ? "Welcome back to YasGo."
          : "Your YasGo account is ready.",
      );
      navigate("/app", { replace: true });
    } catch (cause) {
      const nextFieldErrors = apiFieldErrors(cause);
      setFieldErrors(nextFieldErrors);
      if (!Object.keys(nextFieldErrors).length) {
        setError(apiErrorMessage(cause, "Something went wrong."));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page className="auth-page">
      <aside className="auth-art">
        <Link to="/" className="auth-back">
          <ArrowLeft /> Back home
        </Link>
        <img src="/yasgo-truck-logo.png" alt="YasGo" />
        <div>
          <span className="eyebrow eyebrow--light">
            Freight without guesswork
          </span>
          <h2>
            {mode === "login"
              ? "Your deliveries are ready."
              : "Start shipping with YasGo."}
          </h2>
          <p>Book drivers, manage offers and track deliveries live.</p>
        </div>
        <RouteArt compact />
        <ul>
          <li>
            <Check /> 69 wilayas
          </li>
          <li>
            <Check /> Verified drivers
          </li>
          <li>
            <Check /> Live updates
          </li>
        </ul>
      </aside>
      <section className="auth-form-wrap">
        <div className="auth-form">
          <Link to="/" className="auth-mobile-logo">
            <img src="/yasgo-truck-logo.png" alt="YasGo" />
          </Link>
          <span className="eyebrow">
            {mode === "login" ? "Welcome back" : "Join YasGo"}
          </span>
          <h1>{mode === "login" ? "Welcome back." : "Create your account."}</h1>
          <p>
            {mode === "login"
              ? "Sign in to manage your deliveries."
              : "Choose how you’ll use YasGo."}
          </p>
          {mode === "register" && (
            <div className="role-switch">
              <button
                type="button"
                className={role === "user" ? "active" : ""}
                onClick={() => setRole("user")}
              >
                <UserRound /> I send goods
              </button>
              <button
                type="button"
                className={role === "driver" ? "active" : ""}
                onClick={() => setRole("driver")}
              >
                <Truck /> I drive
              </button>
            </div>
          )}
          <form onSubmit={submit}>
            {mode === "register" && (
              <>
                <Field label="Full name" error={fieldErrors.fullName}>
                  <div className="input-wrap">
                    <UserRound />
                    <input
                      name="fullName"
                      autoComplete="name"
                      placeholder="Your full name"
                      minLength={2}
                      required
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      onChange={() => clearError("fullName")}
                    />
                  </div>
                </Field>
                <Field
                  label="Mobile number"
                  hint="Enter 9 digits after the +213 country code"
                  error={fieldErrors.phone}
                >
                  <div className="input-wrap phone-input-wrap">
                    <Phone />
                    <span className="phone-prefix" aria-label="Algerian country code">
                      +213
                    </span>
                    <input
                      name="phone"
                      autoComplete="tel"
                      inputMode="numeric"
                      placeholder="555 123 456"
                      pattern="[5-7][0-9]{8}"
                      required
                      aria-invalid={Boolean(fieldErrors.phone)}
                      onChange={(event) => {
                        event.currentTarget.value = normalizeAlgerianNationalPhone(
                          event.currentTarget.value,
                        );
                        clearError("phone");
                      }}
                    />
                  </div>
                </Field>
              </>
            )}
            <Field label="Email address" error={fieldErrors.email}>
              <div className="input-wrap">
                <Mail />
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  aria-invalid={Boolean(fieldErrors.email)}
                  onChange={() => clearError("email")}
                />
              </div>
            </Field>
            <Field
              label="Password"
              hint={mode === "register" ? "At least 8 characters" : undefined}
              error={fieldErrors.password}
            >
              <div className="input-wrap">
                <LockKeyhole />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  placeholder="••••••••"
                  minLength={mode === "register" ? 8 : 1}
                  required
                  aria-invalid={Boolean(fieldErrors.password)}
                  onChange={() => clearError("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </Field>
            {mode === "login" && (
              <Link className="forgot" to="/forgot-password">
                Forgot password?
              </Link>
            )}
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <Button busy={busy} type="submit" className="auth-submit">
              {mode === "login" ? "Log in" : "Create account"}
              <ArrowRight size={18} />
            </Button>
          </form>
          <p className="auth-swap">
            {mode === "login" ? "New to YasGo?" : "Already have an account?"}{" "}
            <Link to={mode === "login" ? "/register" : "/login"}>
              {mode === "login" ? "Create an account" : "Log in"}
            </Link>
          </p>
        </div>
      </section>
    </Page>
  );
}
