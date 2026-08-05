import { useState } from "react";
import { ArrowRight, Box, CheckCircle2, Eye, EyeOff, Radio, ShieldCheck, Truck } from "lucide-react";
import { apiFetch } from "../lib/api";
import { logoUrl } from "../assets";
import { Button, Field, Sheet } from "../components/UI";

const emptyRegister = { fullName: "", email: "", phone: "+213", password: "", accountType: "user" };

export default function AuthScreen({ onLogin, onRegister, health }) {
  const [mode, setMode] = useState("login");
  const [login, setLogin] = useState({ email: "", password: "" });
  const [register, setRegister] = useState(emptyRegister);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const resetToken = new URLSearchParams(window.location.search).get("resetToken") || "";
  const [recovery, setRecovery] = useState(resetToken ? "reset" : "");
  const [recoveryForm, setRecoveryForm] = useState({ email: "", token: resetToken, newPassword: "" });

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    try {
      if (mode === "login") await onLogin(login);
      else {
        await onRegister(register);
        setLogin({ email: register.email, password: register.password });
        setSuccess("Account ready — sign in to start moving.");
        setMode("login");
      }
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function submitRecovery(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (recovery === "forgot") {
        await apiFetch("/auth/forgot-password", { method: "POST", body: { email: recoveryForm.email }, retry: false });
        setRecovery(""); setSuccess("If that account exists, reset instructions are on the way.");
      } else {
        await apiFetch("/auth/reset-password", { method: "POST", body: { token: recoveryForm.token, newPassword: recoveryForm.newPassword }, retry: false });
        window.history.replaceState({}, "", window.location.pathname); setRecovery(""); setSuccess("Password reset. You can sign in now.");
      }
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  const data = mode === "login" ? login : register;
  const update = (key, value) => mode === "login" ? setLogin({ ...login, [key]: value }) : setRegister({ ...register, [key]: value });

  return <main className="auth-screen">
    <section className="auth-visual">
      <nav className="auth-brand"><img src={logoUrl} alt="YasGo" /><span className={`api-chip api-chip--${health}`}><Radio size={13} /> API {health}</span></nav>
      <div className="auth-copy reveal"><span className="kicker kicker--light"><Box size={15} /> Merchandise transport, made simple</span><h1>Your goods.<br/><em>Going places.</em></h1><p>Find trusted drivers already heading your way and move merchandise across Algeria with less empty road.</p></div>
      <div className="auth-route-card reveal reveal--delay">
        <div className="auth-route-card__road"><span className="moving-truck"><Truck size={21} /></span><i /><b /></div>
        <div><span><small>Pickup</small><strong>Alger Centre</strong></span><ArrowRight size={18}/><span><small>Destination</small><strong>Oran</strong></span></div>
        <footer><span><CheckCircle2 size={16}/> Verified drivers</span><span><ShieldCheck size={16}/> Secured goods</span></footer>
      </div>
      <div className="orb orb--one"/><div className="orb orb--two"/>
    </section>

    <section className="auth-form-side">
      <div className="mobile-auth-logo"><img src={logoUrl} alt="YasGo"/><span className={`health-light health-light--${health}`} /></div>
      <div className="auth-form-wrap">
        <header><span className="kicker">{mode === "login" ? "Welcome back" : "Join the route"}</span><h2>{mode === "login" ? "Ready to move?" : "Create your account"}</h2><p>{mode === "login" ? "Sign in to your YasGo transport space." : "Send goods or earn on routes you already drive."}</p></header>
        <div className="auth-tabs"><button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Sign in</button><button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>Register</button></div>
        {success ? <div className="alert alert--success"><CheckCircle2 size={18}/>{success}</div> : null}
        {error ? <div className="alert alert--error" role="alert">{error}</div> : null}
        <form className="auth-form" onSubmit={submit}>
          {mode === "register" ? <>
            <Field label="Full name"><input autoFocus required autoComplete="name" placeholder="Islam Gacem" value={register.fullName} onChange={(e) => update("fullName", e.target.value)} /></Field>
            <Field label="Mobile number" hint="Use the +213 format"><input required autoComplete="tel" placeholder="+213555123456" value={register.phone} onChange={(e) => update("phone", e.target.value)} /></Field>
          </> : null}
          <Field label="Email address"><input autoFocus={mode === "login"} required type="email" autoComplete="email" placeholder="you@example.com" value={data.email} onChange={(e) => update("email", e.target.value)} /></Field>
          <Field label="Password"><span className="input-with-button"><input required minLength={mode === "register" ? 8 : 1} type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="At least 8 characters" value={data.password} onChange={(e) => update("password", e.target.value)} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></span>{mode === "login" ? <button className="forgot-link" type="button" onClick={() => { setError(""); setRecovery("forgot"); }}>Forgot password?</button> : null}</Field>
          {mode === "register" ? <Field label="I want to"><div className="role-picker"><button type="button" className={register.accountType === "user" ? "active" : ""} onClick={() => update("accountType", "user")}><Box size={20}/><span><strong>Send goods</strong><small>Create transport requests</small></span></button><button type="button" className={register.accountType === "driver" ? "active" : ""} onClick={() => update("accountType", "driver")}><Truck size={20}/><span><strong>Drive & earn</strong><small>Carry matching goods</small></span></button></div></Field> : null}
          <Button type="submit" loading={busy} size="lg">{mode === "login" ? "Sign in" : "Create account"}<ArrowRight size={19}/></Button>
        </form>
        <p className="auth-legal">By continuing, you agree to YasGo’s terms and privacy policy.</p>
      </div>
    </section>
    {recovery ? <Sheet title={recovery === "forgot" ? "Reset your password" : "Choose a new password"} subtitle={recovery === "forgot" ? "We’ll email you a secure, one-time reset link." : "Enter the token from your email and a new password."} onClose={() => setRecovery("")}><form className="sheet-form" onSubmit={submitRecovery}>{error ? <div className="alert alert--error">{error}</div> : null}{recovery === "forgot" ? <Field label="Email address"><input autoFocus required type="email" value={recoveryForm.email} onChange={(e) => setRecoveryForm({ ...recoveryForm, email: e.target.value })}/></Field> : <><Field label="Reset token"><input required minLength="32" value={recoveryForm.token} onChange={(e) => setRecoveryForm({ ...recoveryForm, token: e.target.value })}/></Field><Field label="New password" hint="At least 8 characters"><input autoFocus required type="password" minLength="8" value={recoveryForm.newPassword} onChange={(e) => setRecoveryForm({ ...recoveryForm, newPassword: e.target.value })}/></Field></>}<Button size="lg" loading={busy}>{recovery === "forgot" ? "Send reset instructions" : "Set new password"}<ArrowRight size={18}/></Button></form></Sheet> : null}
  </main>;
}
