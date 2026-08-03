import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  Power,
  Radio,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../state/AuthContext";
import { Button, Card, useToast } from "./ui";
import type { Account } from "../types";

export default function DriverAvailabilityCard() {
  const { account, updateAccount } = useAuth();
  const { toast } = useToast();
  const [permission, setPermission] = useState<
      PermissionState | "unsupported" | "checking"
    >("checking"),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!navigator.geolocation) return setPermission("unsupported");
    if (!navigator.permissions?.query) return setPermission("prompt");
    let status: PermissionStatus;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((value) => {
        status = value;
        const update = () => setPermission(value.state);
        update();
        value.addEventListener("change", update);
      })
      .catch(() => setPermission("prompt"));
    return () =>
      status?.removeEventListener("change", () => setPermission(status.state));
  }, []);
  if (!account || account.role !== "driver") return null;
  const approved = account.driverApprovalStatus === "approved",
    allowed =
      approved && account.status === "active" && permission === "granted";
  async function toggle() {
    const current = account;
    if (!current) return;
    if (!allowed) {
      toast(
        "Approve the account and enable location before going online.",
        "error",
      );
      return;
    }
    if (
      current.isOnline &&
      !window.confirm(
        "Go offline? You will stop receiving new matching requests.",
      )
    )
      return;
    setBusy(true);
    try {
      let location;
      if (!current.isOnline) {
        const position = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000,
          }),
        );
        location = {
          type: "Point" as const,
          coordinates: [
            position.coords.longitude,
            position.coords.latitude,
          ] as [number, number],
        };
      }
      const response = await api.patch<{ account: Account }>(
        "/drivers/me/availability",
        { isOnline: !current.isOnline, ...(location ? { location } : {}) },
      );
      updateAccount(response.data.account);
      toast(
        response.data.account.isOnline
          ? "You’re online and ready for requests."
          : "You’re offline.",
      );
    } catch (cause) {
      toast(
        cause instanceof ApiError
          ? cause.message
          : "Unable to change availability.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  function enable() {
    navigator.geolocation.getCurrentPosition(
      () => setPermission("granted"),
      () => toast("Location access is required while you are online.", "error"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  return (
    <Card
      className={`driver-availability ${account.isOnline ? "is-online" : ""}`}
    >
      <div className="driver-availability__main">
        <span className="driver-availability__signal">
          <Radio />
          <i />
        </span>
        <div>
          <small>Driver availability</small>
          <h2>{account.isOnline ? "You’re online" : "You’re offline"}</h2>
          <p>
            {account.isOnline
              ? "Compatible delivery requests can reach you now."
              : "Go online when you’re ready to receive requests."}
          </p>
        </div>
        <Button
          variant={account.isOnline ? "secondary" : "primary"}
          icon={<Power />}
          busy={busy}
          disabled={!allowed}
          onClick={toggle}
        >
          {account.isOnline ? "Go offline" : "Go online"}
        </Button>
      </div>
      {!approved ? (
        <div className="availability-notice">
          <AlertTriangle />
          <span>
            <strong>Driver approval required</strong>
            <small>Complete verification before going online.</small>
          </span>
        </div>
      ) : permission !== "granted" ? (
        <div className="availability-notice">
          <LocateFixed />
          <span>
            <strong>Location access required</strong>
            <small>
              Used to find nearby requests and track active deliveries.
            </small>
          </span>
          <Button variant="secondary" onClick={enable}>
            Enable
          </Button>
        </div>
      ) : (
        <div className="availability-ready">
          <CheckCircle2 />
          <span>Location permission ready</span>
        </div>
      )}
    </Card>
  );
}
