import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { stop } from "../lib/format";

const ALGER = [36.7538, 3.0588];
const ORAN = [35.6971, -0.6417];

export function coordinatesOf(value, fallback) {
  const coordinates = Array.isArray(value)
    ? value
    : value?.location?.coordinates || value?.center?.coordinates || value?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return fallback;
  const [longitude, latitude] = coordinates.map(Number);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return fallback;
  return [latitude, longitude];
}

function labelOf(value, fallback) {
  if (typeof value === "string") return value;
  const label = stop(value);
  return label === "Not set" ? fallback : label;
}

function markerIcon(type) {
  return L.divIcon({
    className: "yasgo-marker-shell",
    html: `<span class="yasgo-map-marker yasgo-map-marker--${type}"><i></i></span>`,
    iconSize: type === "live" ? [42, 42] : [30, 30],
    iconAnchor: type === "live" ? [21, 21] : [15, 15],
  });
}

function addTooltip(marker, label) {
  const content = document.createElement("span");
  content.textContent = label;
  marker.bindTooltip(content, { direction: "top", offset: [0, -12], opacity: 0.95 });
}

export function MiniRouteMap({
  from = "Alger",
  to = "Oran",
  active = false,
  interactive = false,
  liveLocation,
  accuracyMeters,
  arrivalRadiusMeters,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const fromCoordinates = coordinatesOf(from, ALGER);
  const toCoordinates = coordinatesOf(to, ORAN);
  const liveCoordinates = coordinatesOf(liveLocation, null);
  const fromLabel = labelOf(from, "Pickup");
  const toLabel = labelOf(to, "Destination");

  useEffect(() => {
    const map = L.map(containerRef.current, {
      attributionControl: true,
      dragging: interactive,
      doubleClickZoom: interactive,
      scrollWheelZoom: interactive,
      touchZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
      zoomControl: interactive,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resizeObserver?.observe(containerRef.current);
    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layerRef.current;
    if (!map || !layers) return;
    layers.clearLayers();

    L.polyline([fromCoordinates, toCoordinates], {
      color: "#ffffff",
      opacity: 0.95,
      weight: 9,
    }).addTo(layers);
    L.polyline([fromCoordinates, toCoordinates], {
      color: "#6817dc",
      dashArray: "10 8",
      lineCap: "round",
      opacity: 0.9,
      weight: 4,
    }).addTo(layers);

    const pickupMarker = L.marker(fromCoordinates, { icon: markerIcon("pickup"), title: fromLabel }).addTo(layers);
    const destinationMarker = L.marker(toCoordinates, { icon: markerIcon("destination"), title: toLabel }).addTo(layers);
    addTooltip(pickupMarker, fromLabel);
    addTooltip(destinationMarker, toLabel);

    if (active && Number(arrivalRadiusMeters) > 0) {
      L.circle(toCoordinates, {
        color: "#6817dc",
        fillColor: "#6817dc",
        fillOpacity: 0.08,
        opacity: 0.65,
        radius: Number(arrivalRadiusMeters),
        weight: 2,
      }).addTo(layers);
    }

    const boundsPoints = [fromCoordinates, toCoordinates];
    if (liveCoordinates) {
      const liveMarker = L.marker(liveCoordinates, {
        icon: markerIcon("live"),
        title: "Driver live location",
        zIndexOffset: 1000,
      }).addTo(layers);
      addTooltip(liveMarker, "Driver live location");
      if (Number(accuracyMeters) > 0) {
        L.circle(liveCoordinates, {
          color: "#ff2475",
          fillColor: "#ff2475",
          fillOpacity: 0.08,
          opacity: 0.35,
          radius: Number(accuracyMeters),
          weight: 1,
        }).addTo(layers);
      }
      boundsPoints.push(liveCoordinates);
    }

    map.fitBounds(L.latLngBounds(boundsPoints), {
      animate: false,
      maxZoom: active ? 13 : 8,
      padding: active ? [44, 44] : [26, 26],
    });
    const resizeFrame = requestAnimationFrame(() => {
      if (mapRef.current === map) map.invalidateSize({ animate: false });
    });
    return () => cancelAnimationFrame(resizeFrame);
  }, [fromCoordinates[0], fromCoordinates[1], toCoordinates[0], toCoordinates[1], liveCoordinates?.[0], liveCoordinates?.[1], accuracyMeters, arrivalRadiusMeters, active, fromLabel, toLabel]);

  return <div
    className={`mini-map leaflet-route-map ${active ? "mini-map--active" : "mini-map--static"}`}
    role="region"
    aria-label={`OpenStreetMap route from ${fromLabel} to ${toLabel}${liveCoordinates ? " with the driver's live position" : ""}`}
  ><div ref={containerRef} className="leaflet-route-map__canvas"/></div>;
}
