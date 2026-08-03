import { useEffect } from "react";
import { io } from "socket.io-client";
import { tokenStore } from "../lib/api";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export function useRealtime(
  resource: { type: "delivery" | "request"; id: string } | null,
  onEvent: () => void,
) {
  const resourceId = resource?.id;
  const resourceType = resource?.type;
  useEffect(() => {
    const token = tokenStore.get();
    if (!token || !resourceId || !resourceType) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });
    const subscribe = () =>
      socket.emit(`${resourceType}.subscribe`, {
        [`${resourceType}Id`]: resourceId,
      });
    socket.on("connect", subscribe);
    const events =
      resourceType === "delivery"
        ? [
            "delivery.status.updated",
            "delivery.location.updated",
            "delivery.arrival-eligibility.updated",
            "review.created",
          ]
        : [
            "offer.created",
            "offer.countered",
            "offer.updated",
            "request.cancelled",
          ];
    events.forEach((event) => socket.on(event, onEvent));
    return () => {
      socket.emit(`${resourceType}.unsubscribe`, {
        [`${resourceType}Id`]: resourceId,
      });
      socket.disconnect();
    };
  }, [resourceId, resourceType, onEvent]);
}
