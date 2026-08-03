import { Route as RouteIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api } from "../lib/api";
import { stopLabel } from "../lib/format";
import type { Stop } from "../types";

type DrivingRoute = {
  coordinates: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  provider: string;
};

const ALGER: [number, number] = [36.7538, 3.0588],
  ORAN: [number, number] = [35.6971, -0.6417];
function coordinatesOf(
  value: unknown,
  fallback: [number, number],
): [number, number] {
  const candidate = Array.isArray(value)
    ? value
    : (value as any)?.location?.coordinates ||
      (value as any)?.center?.coordinates ||
      (value as any)?.coordinates;
  if (!Array.isArray(candidate) || candidate.length < 2) return fallback;
  const [lng, lat] = candidate.map(Number);
  return Number.isFinite(lng) && Number.isFinite(lat) ? [lat, lng] : fallback;
}
function labelOf(value: unknown, fallback: string) {
  if (typeof value === "string") return value;
  return stopLabel(value as Partial<Stop>, fallback);
}
function icon(type: string) {
  return L.divIcon({
    className: "yasgo-marker-shell",
    html: `<span class="yasgo-map-marker yasgo-map-marker--${type}"><i></i></span>`,
    iconSize: type === "live" ? [42, 42] : [30, 30],
    iconAnchor: type === "live" ? [21, 21] : [15, 15],
  });
}

function routeDistance(meters: number) {
  return meters >= 1000
    ? `${(meters / 1000).toFixed(meters >= 100000 ? 0 : 1)} km`
    : `${Math.round(meters)} m`;
}

function routeDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

export default function RouteMap({
  from,
  to,
  liveLocation,
  accuracyMeters,
  arrivalRadiusMeters = 500,
  active = true,
}: {
  from?: unknown;
  to?: unknown;
  liveLocation?: unknown;
  accuracyMeters?: number;
  arrivalRadiusMeters?: number;
  active?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null),
    mapRef = useRef<L.Map | null>(null),
    layerRef = useRef<L.LayerGroup | null>(null);
  const [roadRoute, setRoadRoute] = useState<DrivingRoute | null>(null);
  const [routeStatus, setRouteStatus] = useState<
    "loading" | "ready" | "fallback"
  >("loading");
  const fromCoords = useMemo(() => coordinatesOf(from, ALGER), [from]),
    toCoords = useMemo(() => coordinatesOf(to, ORAN), [to]),
    live = useMemo(
      () => (liveLocation ? coordinatesOf(liveLocation, ALGER) : null),
      [liveLocation],
    );
  const fromLabel = labelOf(from, "Pickup"),
    toLabel = labelOf(to, "Destination");
  useEffect(() => {
    const controller = new AbortController();
    setRouteStatus("loading");
    setRoadRoute(null);
    const query = new URLSearchParams({
      fromLng: String(fromCoords[1]),
      fromLat: String(fromCoords[0]),
      toLng: String(toCoords[1]),
      toLat: String(toCoords[0]),
    });
    api
      .get<{ route: DrivingRoute }>(
        `/routing/driving?${query.toString()}`,
        controller.signal,
      )
      .then((response) => {
        if (!response.data.route?.coordinates?.length)
          throw new Error("Road route is empty.");
        setRoadRoute(response.data.route);
        setRouteStatus("ready");
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setRoadRoute(null);
        setRouteStatus("fallback");
      });
    return () => controller.abort();
  }, [fromCoords, toCoords]);
  const roadPoints = useMemo<L.LatLngExpression[]>(
    () =>
      roadRoute?.coordinates?.length
        ? roadRoute.coordinates.map(([lng, lat]) => [lat, lng])
        : [fromCoords, toCoords],
    [roadRoute, fromCoords, toCoords],
  );
  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, {
      dragging: true,
      touchZoom: true,
      scrollWheelZoom: false,
      zoomControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    const observer = new ResizeObserver(() =>
      map.invalidateSize({ animate: false }),
    );
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);
  useEffect(() => {
    const map = mapRef.current,
      layers = layerRef.current;
    if (!map || !layers) return;
    layers.clearLayers();
    L.polyline(roadPoints, {
      color: "#fff",
      weight: 9,
      opacity: 0.9,
    }).addTo(layers);
    L.polyline(roadPoints, {
      color: "#6817dc",
      weight: 4,
      dashArray: roadRoute ? undefined : "10 8",
      lineCap: "round",
    }).addTo(layers);
    L.marker(fromCoords, { icon: icon("pickup"), title: fromLabel })
      .bindTooltip(fromLabel)
      .addTo(layers);
    L.marker(toCoords, { icon: icon("destination"), title: toLabel })
      .bindTooltip(toLabel)
      .addTo(layers);
    if (active)
      L.circle(toCoords, {
        color: "#6817dc",
        fillColor: "#6817dc",
        fillOpacity: 0.08,
        radius: arrivalRadiusMeters,
        weight: 2,
      }).addTo(layers);
    const points = [...roadPoints];
    if (live) {
      L.marker(live, {
        icon: icon("live"),
        title: "Driver live location",
        zIndexOffset: 1000,
      })
        .bindTooltip("Driver live location")
        .addTo(layers);
      if (accuracyMeters)
        L.circle(live, {
          color: "#ff2475",
          fillColor: "#ff2475",
          fillOpacity: 0.08,
          radius: accuracyMeters,
          weight: 1,
        }).addTo(layers);
      points.push(live);
    }
    map.fitBounds(L.latLngBounds(points), {
      padding: [38, 38],
      maxZoom: active ? 13 : 8,
    });
    requestAnimationFrame(() => map.invalidateSize({ animate: false }));
  }, [
    fromCoords,
    toCoords,
    roadPoints,
    roadRoute,
    live,
    accuracyMeters,
    arrivalRadiusMeters,
    active,
    fromLabel,
    toLabel,
  ]);
  return (
    <div
      className="live-map leaflet-route-map"
      role="region"
      aria-label={`Map from ${fromLabel} to ${toLabel}`}
    >
      <div ref={container} className="leaflet-route-map__canvas" />
      <div
        className={`route-metric ${routeStatus === "fallback" ? "route-metric--fallback" : ""}`}
        role="status"
      >
        <RouteIcon size={15} />
        {routeStatus === "loading" ? (
          <span>Finding road route…</span>
        ) : roadRoute ? (
          <span>
            <strong>{routeDistance(roadRoute.distanceMeters)}</strong>
            {" · "}
            {routeDuration(roadRoute.durationSeconds)}
          </span>
        ) : (
          <span>Road route unavailable</span>
        )}
      </div>
    </div>
  );
}
