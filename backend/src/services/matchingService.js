const positiveNumberFromEnv = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const requestReadyGraceMinutes = () =>
  positiveNumberFromEnv("MATCH_REQUEST_READY_GRACE_MINUTES", 60);
const requestFutureWindowHours = () =>
  positiveNumberFromEnv("MATCH_REQUEST_FUTURE_WINDOW_HOURS", 48);
const immediateRequestWaitMinutes = () =>
  positiveNumberFromEnv("MATCH_REQUEST_WAIT_MINUTES", 30);

const immediateRequestExpiry = (publishedAt = new Date()) =>
  new Date(
    new Date(publishedAt).getTime() +
      immediateRequestWaitMinutes() * 60 * 1000,
  );

const requestAvailabilityFilter = (now = new Date()) => ({
  $or: [
    { publicationMode: { $ne: "now" } },
    {
      publicationMode: "now",
      matchingStatus: { $ne: "no_drivers" },
      matchingExpiresAt: { $gt: now },
    },
  ],
});

const dateRange = (start, end) => ({
  $gte: new Date(start),
  $lte: new Date(end),
});

const requestDateWindowForTrip = (departureAt) => {
  const departure = new Date(departureAt).getTime();
  const graceMs = requestReadyGraceMinutes() * 60 * 1000;
  const futureMs = requestFutureWindowHours() * 60 * 60 * 1000;
  return dateRange(departure - graceMs, departure + futureMs);
};

const requestTimingFilterForTrip = (departureAt) => ({
  $or: [
    { publicationMode: "now" },
    {
      publicationMode: { $ne: "now" },
      preferredDate: requestDateWindowForTrip(departureAt),
    },
  ],
});

const tripDateWindowForRequest = (preferredDate) => {
  const preferred = new Date(preferredDate).getTime();
  const graceMs = requestReadyGraceMinutes() * 60 * 1000;
  const futureMs = requestFutureWindowHours() * 60 * 60 * 1000;
  return dateRange(preferred - futureMs, preferred + graceMs);
};

module.exports = {
  requestDateWindowForTrip,
  immediateRequestExpiry,
  immediateRequestWaitMinutes,
  requestAvailabilityFilter,
  requestReadyGraceMinutes,
  requestFutureWindowHours,
  requestTimingFilterForTrip,
  tripDateWindowForRequest,
};
