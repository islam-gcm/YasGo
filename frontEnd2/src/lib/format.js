export const items = (payload, key) => {
  const data = payload?.data;
  if (Array.isArray(data)) return data;
  if (key && Array.isArray(data?.[key])) return data[key];
  if (data && typeof data === "object")
    return Object.values(data).find(Array.isArray) || [];
  return [];
};

export const money = (value) =>
  `${new Intl.NumberFormat("fr-DZ").format(Number(value || 0))} DZD`;
export const date = (value, withTime = false) =>
  value
    ? new Intl.DateTimeFormat("en-DZ", {
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
      }).format(new Date(value))
    : "Not set";
export const title = (value = "") =>
  String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
export const stop = (value) =>
  value?.address || value?.wilaya?.nameFr || value?.wilayaCode || "Not set";
export const idOf = (value) => value?.id || value?._id || value;
export const initials = (name = "YasGo") =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

export const centerOf = (wilaya) =>
  wilaya?.center?.coordinates || [3.0588, 36.7538];

export const nearestWilaya = (wilayas = [], coordinates = []) => {
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const [longitude, latitude] = coordinates.map(Number);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;

  return (
    wilayas.reduce((nearest, wilaya) => {
      const [wilayaLongitude, wilayaLatitude] = centerOf(wilaya).map(Number);
      const distance = Math.hypot(
        wilayaLongitude - longitude,
        wilayaLatitude - latitude,
      );
      return !nearest || distance < nearest.distance
        ? { wilaya, distance }
        : nearest;
    }, null)?.wilaya || null
  );
};

export const localInputDate = (offsetHours = 24) => {
  const value = new Date(Date.now() + offsetHours * 3600000);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 16);
};
