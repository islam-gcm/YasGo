const EARTH_RADIUS_METERS = 6371000;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

const distanceMeters = (first, second) => {
  const [lon1, lat1] = first.coordinates;
  const [lon2, lat2] = second.coordinates;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const distanceKm = (first, second) => Math.round((distanceMeters(first, second) / 1000) * 10) / 10;
const roadDistanceKm = (first, second) => Math.round(distanceKm(first, second) * 1.17);

module.exports = { distanceKm, distanceMeters, roadDistanceKm };
