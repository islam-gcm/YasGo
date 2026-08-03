import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, tokenStore } from "../lib/api";
import { idOf, listFrom } from "../lib/format";
import { useAuth } from "../state/AuthContext";
import type { Delivery } from "../types";
import { useToast } from "./ui";
import { shouldPublishLocation } from "../lib/location";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const OFFER_EVENTS = [
  "offer.created",
  "offer.countered",
  "offer.updated",
  "offer.expired",
];
const DELIVERY_EVENTS = [
  "delivery.created",
  "delivery.status.updated",
  "delivery.location.updated",
  "delivery.arrival-eligibility.updated",
];
const OTHER_EVENTS = [
  "request.match.created",
  "request.cancelled",
  "review.created",
];

export default function RealtimeServices() {
  const { account } = useAuth();
  const accountId = account?.id;
  const accountRole = account?.role;
  const { toast } = useToast();
  const [deliveryId, setDeliveryId] = useState("");
  const lastPosition = useRef<{ latitude: number; longitude: number } | null>(
      null,
    ),
    lastSent = useRef(0),
    sending = useRef(false);
  useEffect(() => {
    const token = tokenStore.get();
    if (!accountId || !token) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });
    const changed = (event: string) => (payload: unknown) => {
      const channel = event.startsWith("offer.")
        ? "yasgo:offer-changed"
        : event.startsWith("request.")
          ? "yasgo:request-changed"
          : "yasgo:delivery-state-changed";
      window.dispatchEvent(new CustomEvent(channel, { detail: payload }));
      if (event === "offer.created" || event === "offer.countered")
        toast(
          event === "offer.created"
            ? "A new offer is waiting."
            : "A counteroffer just arrived.",
        );
    };
    [...OFFER_EVENTS, ...DELIVERY_EVENTS, ...OTHER_EVENTS].forEach((event) =>
      socket.on(event, changed(event)),
    );
    return () => {
      socket.disconnect();
    };
  }, [accountId, toast]);
  useEffect(() => {
    if (accountRole !== "driver") return;
    let cancelled = false;
    const find = async () => {
      try {
        const response = await api.get<unknown>("/deliveries/me?limit=100");
        const active = listFrom<Delivery>(response.data).find((item) =>
          ["picked_up", "in_transit"].includes(item.status),
        );
        if (!cancelled) setDeliveryId(active ? idOf(active) : "");
      } catch {
        /* recovery poll retries */
      }
    };
    find();
    const timer = window.setInterval(find, 30000);
    window.addEventListener("yasgo:delivery-state-changed", find);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("yasgo:delivery-state-changed", find);
    };
  }, [accountId, accountRole]);
  useEffect(() => {
    if (!deliveryId || !navigator.geolocation) return;
    lastPosition.current = null;
    lastSent.current = 0;
    const watch = navigator.geolocation.watchPosition(
      async (position) => {
        const next = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
          now = Date.now();
        const prev = lastPosition.current;
        if (
          sending.current ||
          !shouldPublishLocation(prev, next, lastSent.current, now)
        )
          return;
        sending.current = true;
        try {
          const response = await api.post<{
            location: unknown;
            arrivalEligibility: unknown;
          }>(`/deliveries/${deliveryId}/location-updates`, {
            location: {
              type: "Point",
              coordinates: [next.longitude, next.latitude],
            },
            accuracyMeters: Math.min(
              Math.max(position.coords.accuracy || 0, 0),
              1000,
            ),
            recordedAt: new Date(position.timestamp || now).toISOString(),
          });
          lastPosition.current = next;
          lastSent.current = now;
          window.dispatchEvent(
            new CustomEvent("yasgo:delivery-location", {
              detail: { ...response.data },
            }),
          );
        } finally {
          sending.current = false;
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [deliveryId]);
  return null;
}
