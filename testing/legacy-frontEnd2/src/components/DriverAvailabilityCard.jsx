import {
  AlertTriangle,
  CheckCircle2,
  LoaderCircle,
  LocateFixed,
  Radio,
  ShieldAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { locationErrorMessage } from "./CurrentLocationButton";
import { Button, Confirm } from "./UI";

export default function DriverAvailabilityCard({
  account,
  onAccountChange,
  notify,
}) {
  const [permission, setPermission] = useState("checking");
  const [permissionError, setPermissionError] = useState("");
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmOffline, setConfirmOffline] = useState(false);
  const [highlightPermission, setHighlightPermission] = useState(false);
  const highlightTimer = useRef(null);

  useEffect(() => {
    let permissionStatus;
    let cancelled = false;

    if (!navigator.geolocation) {
      setPermission("unsupported");
      return undefined;
    }

    if (!navigator.permissions?.query) {
      setPermission("prompt");
      return undefined;
    }

    const updatePermission = () => {
      if (!cancelled) setPermission(permissionStatus.state);
    };

    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (cancelled) return;
        permissionStatus = status;
        updatePermission();
        permissionStatus.addEventListener?.("change", updatePermission);
      })
      .catch(() => {
        if (!cancelled) setPermission("prompt");
      });

    return () => {
      cancelled = true;
      permissionStatus?.removeEventListener?.("change", updatePermission);
      window.clearTimeout(highlightTimer.current);
    };
  }, []);

  const approved = account.driverApprovalStatus === "approved";
  const blocked = account.status !== "active";
  const permissionGranted = permission === "granted";
  const unavailable = blocked || !approved || !permissionGranted;

  const drawAttentionToPermission = () => {
    if (blocked || !approved || permissionGranted) return;
    window.clearTimeout(highlightTimer.current);
    setHighlightPermission(true);
    highlightTimer.current = window.setTimeout(
      () => setHighlightPermission(false),
      1300,
    );
  };

  const setAvailability = async (isOnline) => {
    setBusy(true);
    try {
      const payload = await apiFetch("/drivers/me/availability", {
        method: "PATCH",
        body: { isOnline },
      });
      onAccountChange(payload.data.account);
      notify(
        isOnline ? "You’re online and ready for requests" : "You’re offline",
      );
    } catch (requestError) {
      notify(requestError.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleAvailability = () => {
    if (unavailable || busy) {
      drawAttentionToPermission();
      return;
    }
    if (account.isOnline) setConfirmOffline(true);
    else setAvailability(true);
  };

  const requestLocationPermission = () => {
    setPermissionError("");
    if (!navigator.geolocation) {
      setPermission("unsupported");
      setPermissionError("This browser does not support device location.");
      return;
    }

    setRequestingPermission(true);
    navigator.geolocation.getCurrentPosition(
      () => {
        setPermission("granted");
        setRequestingPermission(false);
      },
      (error) => {
        setPermission(error.code === 1 ? "denied" : "prompt");
        setPermissionError(locationErrorMessage(error));
        setRequestingPermission(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const statusTitle = blocked
    ? "Account blocked"
    : account.isOnline
      ? "You’re online"
      : "You’re offline";
  const statusText = blocked
    ? "Availability is locked until an administrator restores your account."
    : account.isOnline
      ? "Compatible delivery requests can reach you now."
      : "Go online when you’re ready to receive delivery requests.";

  return (
    <section
      className={`driver-availability ${account.isOnline ? "is-online" : "is-offline"}`}
      aria-labelledby="driver-availability-title"
    >
      <div className="driver-availability__main">
        <span className="driver-availability__signal" aria-hidden="true">
          {busy ? (
            <LoaderCircle className="spin" size={22} />
          ) : (
            <Radio size={22} />
          )}
          <i />
        </span>
        <div className="driver-availability__copy">
          <small>Driver availability</small>
          <h2 id="driver-availability-title">{statusTitle}</h2>
          <p>{statusText}</p>
        </div>
        <div
          className="driver-availability__toggle-hitbox"
          data-testid="availability-hitbox"
          onClick={toggleAvailability}
        >
          <button
            type="button"
            className="availability-switch"
            role="switch"
            aria-checked={Boolean(account.isOnline)}
            aria-label={account.isOnline ? "Go offline" : "Go online"}
            aria-busy={busy || undefined}
            disabled={unavailable || busy}
          >
            <span>{account.isOnline ? "ON" : "OFF"}</span>
            <i />
          </button>
        </div>
      </div>

      {blocked ? (
        <div className="availability-notice availability-notice--blocked">
          <ShieldAlert size={20} />
          <div>
            <strong>Availability unavailable</strong>
            <small>
              Contact YasGo support if you believe this is a mistake.
            </small>
          </div>
        </div>
      ) : !approved ? (
        <div className="availability-notice">
          <AlertTriangle size={20} />
          <div>
            <strong>Driver approval required</strong>
            <small>Complete verification before going online.</small>
          </div>
        </div>
      ) : !permissionGranted ? (
        <div
          className={`driver-permission-banner ${highlightPermission ? "is-highlighted" : ""}`}
          role="status"
        >
          <span>
            <LocateFixed size={20} />
          </span>
          <div>
            <strong>Location access required</strong>
            <small>
              YasGo needs your location while online to find nearby requests.
            </small>
            {permissionError ? <em role="alert">{permissionError}</em> : null}
          </div>
          <Button
            variant="light"
            size="sm"
            loading={requestingPermission}
            onClick={requestLocationPermission}
          >
            Enable location
          </Button>
        </div>
      ) : (
        <div className="availability-ready">
          <CheckCircle2 size={18} />
          <span>Location permission ready</span>
        </div>
      )}

      <Confirm
        open={confirmOffline}
        title="Go offline?"
        message="You’ll stop receiving new delivery requests. Your active deliveries will remain available."
        cancelLabel="Go back online"
        confirmLabel="Confirm"
        busy={busy}
        onCancel={() => setConfirmOffline(false)}
        onConfirm={async () => {
          await setAvailability(false);
          setConfirmOffline(false);
        }}
      />
    </section>
  );
}
