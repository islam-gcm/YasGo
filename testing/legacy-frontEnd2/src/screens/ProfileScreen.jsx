import { useEffect, useState } from "react";
import { Activity, ArrowRight, BadgeCheck, Bell, Camera, ChevronRight, CircleHelp, KeyRound, LogOut, Mail, MapPinned, Phone, ShieldCheck, Star, UserRound } from "lucide-react";
import { apiFetch, resolveApiAssetUrl, upload } from "../lib/api";
import { logoUrl } from "../assets";
import { initials, title } from "../lib/format";
import { Badge, Button, Field, FileDrop, RowButton, Sheet } from "../components/UI";

export default function ProfileScreen({ account, refreshAccount, onNavigate, onLogout, notify }) {
  const [sheet, setSheet] = useState("");
  const [profile, setProfile] = useState({ fullName: account.fullName || "", phone: account.phone || "", avatar: null });
  const [password, setPassword] = useState({ currentPassword: "", newPassword: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("");
  const avatarUrl = resolveApiAssetUrl(account.avatarUrl);

  useEffect(() => {
    if (!profile.avatar) { setAvatarPreview(""); return undefined; }
    const previewUrl = URL.createObjectURL(profile.avatar);
    setAvatarPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profile.avatar]);

  async function updateProfile(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      let avatarFileId;
      if (profile.avatar) avatarFileId = (await upload(profile.avatar, "avatar")).id;
      await apiFetch("/auth/me", { method: "PATCH", body: { fullName: profile.fullName, phone: profile.phone, ...(avatarFileId ? { avatarFileId } : {}) } });
      await refreshAccount(); setProfile((current) => ({ ...current, avatar: null })); notify("Profile updated"); setSheet("");
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function changePassword(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { await apiFetch("/auth/me/password", { method: "PATCH", body: password }); notify("Password changed — please sign in again"); onLogout(); }
    catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function enableNotifications() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return notify("Push notifications are not supported here");
    setBusy(true);
    try {
      const keyPayload = await apiFetch("/push/vapid-public-key", { retry: false });
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return notify("Notification permission was not granted");
      const registration = await navigator.serviceWorker.register(`/sw.js?logo=${encodeURIComponent(logoUrl)}`);
      const raw = keyPayload.data.vapidPublicKey.replace(/-/g, "+").replace(/_/g, "/");
      const padded = raw.padEnd(raw.length + (4 - raw.length % 4) % 4, "=");
      const applicationServerKey = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      const serialized = subscription.toJSON();
      await apiFetch("/push/subscribe", { method: "POST", body: { endpoint: serialized.endpoint, keys: serialized.keys } });
      notify("Journey notifications are enabled");
    } catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  return <div className="screen profile-screen">
    <section className="profile-hero"><div className="profile-hero__glow"/><div className="profile-identity"><span className="profile-avatar">{avatarUrl ? <img src={avatarUrl} alt=""/> : initials(account.fullName)}<button onClick={() => setSheet("edit")} aria-label="Edit profile photo"><Camera size={17}/></button></span><div><span className="kicker kicker--light">{title(account.role)} account</span><h1>{account.fullName}</h1><p>{account.email}</p></div></div><div className="profile-score"><Star size={19} fill="currentColor"/><span><strong>{account.averageRating ? Number(account.averageRating).toFixed(1) : "New"}</strong><small>community rating</small></span></div></section>
    <section className="profile-stats"><div><strong>{account.completedDeliveries || 0}</strong><small>Deliveries</small></div><div><strong>{account.averageRating ? Number(account.averageRating).toFixed(1) : "—"}</strong><small>Rating</small></div><div><strong>{account.role === "driver" ? <Badge value={account.driverApprovalStatus || "not_submitted"}/> : <Badge value={account.status || "active"}/>}</strong><small>Status</small></div></section>
    <div className="profile-layout">
      <section className="profile-group"><header><span className="kicker">Your YasGo</span><h2>Account</h2></header><div><RowButton icon={UserRound} title="Personal information" detail={account.phone || "Add your mobile number"} onClick={() => setSheet("edit")}/><RowButton icon={Activity} title="Activity history" detail="Offers and completed journeys" onClick={() => onNavigate("activity")}/><RowButton icon={KeyRound} title="Password & security" detail="Update your sign-in password" onClick={() => setSheet("password")}/></div></section>
      <section className="profile-group"><header><span className="kicker">Preferences</span><h2>Experience</h2></header><div><RowButton icon={Bell} title="Notifications" detail={busy ? "Enabling notifications…" : "Journey and offer updates"} onClick={enableNotifications}/><RowButton icon={MapPinned} title="Service area" detail="All 69 Algerian wilayas" onClick={() => notify("YasGo currently serves all active Algerian wilayas")}/><RowButton icon={CircleHelp} title="Help & support" detail="We’re here for your route" onClick={() => notify("Support messaging will be available soon")}/></div></section>
      <section className="profile-group profile-group--danger"><div><RowButton icon={LogOut} title="Sign out" detail="End this session on this device" danger onClick={onLogout}/></div></section>
    </div>
    <footer className="profile-footer"><img src={logoUrl} alt="YasGo"/><p>Merchandise transport across Algeria<br/>Version 2.0 · made for the road</p></footer>

    {sheet === "edit" ? <Sheet wide title="Personal information" subtitle="Keep your contact details current." onClose={() => setSheet("")}><form className="sheet-form" onSubmit={updateProfile}>{error ? <div className="alert alert--error">{error}</div> : null}<div className="edit-avatar-preview"><span>{avatarPreview ? <img src={avatarPreview} alt="Preview"/> : avatarUrl ? <img src={avatarUrl} alt=""/> : initials(profile.fullName)}</span><FileDrop imageOnly label="Choose a new profile photo" file={profile.avatar} onChange={(avatar) => setProfile({ ...profile, avatar })}/></div><Field label="Full name"><input required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}/></Field><Field label="Mobile number" hint="Algerian +213 format"><input required value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })}/></Field><Field label="Email address" hint="Email changes are not supported"><input disabled value={account.email}/></Field><Button size="lg" loading={busy}>Save changes <ArrowRight size={18}/></Button></form></Sheet> : null}
    {sheet === "password" ? <Sheet title="Change password" subtitle="You’ll be signed out of every device." onClose={() => setSheet("")}><form className="sheet-form" onSubmit={changePassword}>{error ? <div className="alert alert--error">{error}</div> : null}<Field label="Current password"><input autoFocus required type="password" value={password.currentPassword} onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })}/></Field><Field label="New password" hint="At least 8 characters"><input required type="password" minLength="8" value={password.newPassword} onChange={(e) => setPassword({ ...password, newPassword: e.target.value })}/></Field><Button size="lg" loading={busy}>Update password <ShieldCheck size={18}/></Button></form></Sheet> : null}
  </div>;
}
