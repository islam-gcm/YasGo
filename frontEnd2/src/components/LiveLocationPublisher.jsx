import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { idOf, items } from "../lib/format";

const MIN_SEND_INTERVAL_MS = 5000;
const HEARTBEAT_INTERVAL_MS = 15000;
const MIN_MOVEMENT_METERS = 15;

export function distanceBetweenMeters(first, second) {
  if (!first || !second) return Infinity;
  const toRadians = (value) => value * Math.PI / 180;
  const earthRadius = 6371000;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(toRadians(first.latitude)) * Math.cos(toRadians(second.latitude))
    * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function shouldPublishLocation(previous, next, lastSentAt, now = Date.now()) {
  if (!previous || !lastSentAt) return true;
  const elapsed = now - lastSentAt;
  if (elapsed >= HEARTBEAT_INTERVAL_MS) return true;
  return elapsed >= MIN_SEND_INTERVAL_MS
    && distanceBetweenMeters(previous, next) >= MIN_MOVEMENT_METERS;
}

function broadcast(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export default function LiveLocationPublisher({ account, notify }) {
  const [activeDeliveryId, setActiveDeliveryId] = useState("");
  const lastPositionRef = useRef(null);
  const lastSentAtRef = useRef(0);
  const sendingRef = useRef(false);
  const lastErrorRef = useRef("");

  useEffect(() => {
    if (account.role !== "driver") return undefined;
    let cancelled = false;
    const refreshActiveDelivery = async () => {
      try {
        const payload = await apiFetch("/deliveries/me?limit=100");
        const active = items(payload).find((delivery) => ["picked_up", "in_transit"].includes(delivery.status));
        if (!cancelled) setActiveDeliveryId(active ? idOf(active) : "");
      } catch { /* the next status event or recovery poll retries */ }
    };
    const handleDeliveryChange = () => refreshActiveDelivery();
    refreshActiveDelivery();
    const recoveryInterval = window.setInterval(refreshActiveDelivery, 30000);
    window.addEventListener("yasgo:delivery-state-changed", handleDeliveryChange);
    return () => {
      cancelled = true;
      window.clearInterval(recoveryInterval);
      window.removeEventListener("yasgo:delivery-state-changed", handleDeliveryChange);
    };
  }, [account.id, account.role]);

  useEffect(() => {
    if (!activeDeliveryId) {
      broadcast("yasgo:tracking-status", { status: "idle" });
      return undefined;
    }
    if (!navigator.geolocation) {
      broadcast("yasgo:tracking-status", { status: "unsupported", message: "Live GPS is not supported by this browser." });
      return undefined;
    }

    lastPositionRef.current = null;
    lastSentAtRef.current = 0;
    broadcast("yasgo:tracking-status", { status: "starting", deliveryId: activeDeliveryId });

    const watchId = navigator.geolocation.watchPosition(async (position) => {
      const next = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const now = Date.now();
      if (sendingRef.current || !shouldPublishLocation(lastPositionRef.current, next, lastSentAtRef.current, now)) return;
      sendingRef.current = true;
      try {
        const payload = await apiFetch(`/deliveries/${activeDeliveryId}/location-updates`, {
          method: "POST",
          body: {
            location: { type: "Point", coordinates: [next.longitude, next.latitude] },
            accuracyMeters: Math.min(Math.max(position.coords.accuracy || 0, 0), 1000),
            recordedAt: new Date(position.timestamp || now).toISOString(),
          },
        });
        lastPositionRef.current = next;
        lastSentAtRef.current = now;
        lastErrorRef.current = "";
        const detail = { ...payload.data.location, arrivalEligibility: payload.data.arrivalEligibility };
        broadcast("yasgo:delivery-location", detail);
        broadcast("yasgo:tracking-status", { status: "live", deliveryId: activeDeliveryId, recordedAt: detail.recordedAt });
      } catch (requestError) {
        broadcast("yasgo:tracking-status", { status: "error", deliveryId: activeDeliveryId, message: requestError.message });
      } finally {
        sendingRef.current = false;
      }
    }, (geoError) => {
      const message = geoError.code === 1
        ? "Location permission is required for automatic live tracking."
        : `Live location unavailable: ${geoError.message}`;
      broadcast("yasgo:tracking-status", { status: geoError.code === 1 ? "permission_denied" : "error", deliveryId: activeDeliveryId, message });
      if (lastErrorRef.current !== message) {
        lastErrorRef.current = message;
        notify(message, "error");
      }
    }, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 20000,
    });

    return () => navigator.geolocation.clearWatch(watchId);
  }, [activeDeliveryId, notify]);

  return null;
}
