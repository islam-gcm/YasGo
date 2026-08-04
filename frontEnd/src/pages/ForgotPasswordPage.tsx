import { ArrowLeft, Mail } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Field, Page } from "../components/ui";
import {
  api,
  apiErrorMessage,
  apiFieldErrors,
  type FieldErrors,
} from "../lib/api";

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFieldErrors({});
    const data = new FormData(event.currentTarget);
    try {
      await api.post(
        "/auth/forgot-password",
        { email: String(data.get("email")) },
        false,
      );
      setSent(true);
    } catch (cause) {
      const nextFieldErrors = apiFieldErrors(cause);
      setFieldErrors(nextFieldErrors);
      if (!Object.keys(nextFieldErrors).length)
        setError(
          apiErrorMessage(
            cause,
            "We couldn't send the reset instructions. Please try again.",
          ),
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
      {sent ? (
        <div>
          <span className="success-icon">
            <Mail />
          </span>
          <h1>Check your inbox.</h1>
          <p>
            If the account exists, we sent instructions to reset its password.
          </p>
          <Link className="button button--primary" to="/login">
            Return to login
          </Link>
        </div>
      ) : (
        <form onSubmit={submit}>
          <span className="eyebrow">Account recovery</span>
          <h1>Reset your password.</h1>
          <p>Enter your email and we’ll send secure instructions.</p>
          <Field label="Email" error={fieldErrors.email}>
            <input
              name="email"
              type="email"
              required
              autoFocus
              aria-invalid={Boolean(fieldErrors.email)}
              onChange={() => setFieldErrors({})}
            />
          </Field>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" busy={busy}>
            Send reset instructions
          </Button>
        </form>
      )}
    </Page>
  );
}
