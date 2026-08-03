import { ArrowLeft, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Field, Page } from "../components/ui";
import { api, ApiError } from "../lib/api";

export default function ResetPasswordPage() {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const token = params.get("token") || "";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const password = String(data.get("newPassword")),
      confirm = String(data.get("confirmPassword"));
    if (password !== confirm) {
      setError("Passwords do not match.");
      setBusy(false);
      return;
    }
    try {
      await api.post(
        "/auth/reset-password",
        { token, newPassword: password },
        false,
      );
      navigate("/login?reset=success");
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : "Unable to reset password.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page className="simple-auth">
      <Link to="/login">
        <ArrowLeft /> Back to login
      </Link>
      <img src="/yasgo-truck-logo.png" alt="YasGo" />
      <form onSubmit={submit}>
        <span className="eyebrow">Secure recovery</span>
        <h1>Choose a new password.</h1>
        <p>This reset link can only be used once.</p>
        {!token && (
          <div className="form-error">
            The reset token is missing. Open the complete link from your email.
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
        <Field label="New password">
          <input
            name="newPassword"
            type="password"
            minLength={8}
            required
            autoFocus
          />
        </Field>
        <Field label="Confirm password">
          <input
            name="confirmPassword"
            type="password"
            minLength={8}
            required
          />
        </Field>
        <Button
          type="submit"
          busy={busy}
          disabled={!token}
          icon={<ShieldCheck />}
        >
          Set new password
        </Button>
      </form>
    </Page>
  );
}
