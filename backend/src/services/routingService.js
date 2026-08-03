const { ApiError } = require("../utils/ApiError");

const cache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_LIMIT = 250;

const routeKey = ({ fromLng, fromLat, toLng, toLat }) =>
  [fromLng, fromLat, toLng, toLat]
    .map((value) => Number(value).toFixed(5))
    .join(":");

const trimCache = () => {
  while (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
};

const getDrivingRoute = async (coordinates) => {
  const key = routeKey(coordinates);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) cache.delete(key);

  const baseUrl = (process.env.OSRM_BASE_URL || "https://router.project-osrm.org").replace(
    /\/$/,
    "",
  );
  const path = `${coordinates.fromLng},${coordinates.fromLat};${coordinates.toLng},${coordinates.toLat}`;
  const url = `${baseUrl}/route/v1/driving/${path}?overview=simplified&geometries=geojson&steps=false&alternatives=false`;

  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "YasGo/1.0" },
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    throw new ApiError(
      503,
      "ROUTING_UNAVAILABLE",
      "Road routing is temporarily unavailable.",
      { cause: error?.name || "network_error" },
    );
  }

  if (!response.ok) {
    throw new ApiError(
      503,
      "ROUTING_UNAVAILABLE",
      "Road routing is temporarily unavailable.",
    );
  }

  const payload = await response.json();
  const route = payload.routes?.[0];
  const routeCoordinates = route?.geometry?.coordinates;
  if (
    payload.code !== "Ok" ||
    !Array.isArray(routeCoordinates) ||
    routeCoordinates.length < 2
  ) {
    throw new ApiError(
      422,
      "ROAD_ROUTE_NOT_FOUND",
      "No drivable route was found between these locations.",
    );
  }

  const value = {
    coordinates: routeCoordinates,
    distanceMeters: Math.round(route.distance),
    durationSeconds: Math.round(route.duration),
    provider: "osrm",
  };
  trimCache();
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
};

const clearRoutingCache = () => cache.clear();

module.exports = { clearRoutingCache, getDrivingRoute };
