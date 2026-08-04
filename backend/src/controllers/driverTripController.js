const { Delivery } = require("../models/Delivery");
const { DeliveryRequest } = require("../models/DeliveryRequest");
const { DriverApplication } = require("../models/DriverApplication");
const { DriverTrip } = require("../models/DriverTrip");
const { Vehicle } = require("../models/Vehicle");
const { ApiError } = require("../utils/ApiError");
const { distanceKm, roadDistanceKm } = require("../utils/geo");
const { getPagination, paginated } = require("../utils/pagination");
const { calculatePriceEstimate } = require("../services/pricingService");
const { buildTripArea } = require("../services/resourceService");
const {
  requestAvailabilityFilter,
  requestTimingFilterForTrip,
} = require("../services/matchingService");

const tripPopulate = [
  { path: "vehicle", select: "make model year registrationNumber capacityKg capacityVolumeM3 hasRefrigeration isActive" },
  { path: "departure.wilaya", select: "code nameAr nameFr center" },
  { path: "arrival.wilaya", select: "code nameAr nameFr center" },
];

const assertApprovedDriver = async (driverId) => {
  const application = await DriverApplication.findOne({ driver: driverId, status: "approved" });
  if (!application) {
    throw new ApiError(403, "APPLICATION_NOT_APPROVED",
      "A driver must have an approved application before creating a trip.");
  }
};

const createTrip = async (req, res) => {
  await assertApprovedDriver(req.user.id);
  const input = req.validated.body;
  const vehicle = await Vehicle.findOne({ _id: input.vehicleId, driver: req.user.id, isActive: true });
  if (!vehicle) throw new ApiError(400, "INVALID_VEHICLE", "An active vehicle owned by the driver is required.");
  const departure = await buildTripArea(input.departure);
  const arrival = input.arrival ? await buildTripArea(input.arrival) : undefined;
  const trip = await DriverTrip.create({
    driver: req.user.id,
    vehicle: vehicle.id,
    departure,
    arrival,
    departureAt: input.departureAt,
    shift: input.shift,
  });
  await trip.populate(tripPopulate);
  res.status(201).json({ success: true, data: { trip } });
};

const listMyTrips = async (req, res) => {
  const filter = { driver: req.user.id };
  if (req.query.status) filter.status = req.query.status;
  const trips = await DriverTrip.find(filter).populate(tripPopulate).sort({ departureAt: -1 });
  res.json({ success: true, data: { trips } });
};

const getTrip = async (req, res) => {
  const trip = await DriverTrip.findOne({ _id: req.params.tripId, driver: req.user.id }).populate(tripPopulate);
  if (!trip && req.user.role !== "admin") throw new ApiError(404, "TRIP_NOT_FOUND", "The trip was not found.");
  const adminTrip = trip || (await DriverTrip.findById(req.params.tripId).populate(tripPopulate));
  if (!adminTrip) throw new ApiError(404, "TRIP_NOT_FOUND", "The trip was not found.");
  res.json({ success: true, data: { trip: adminTrip } });
};

const updateTrip = async (req, res) => {
  const trip = await DriverTrip.findOne({ _id: req.params.tripId, driver: req.user.id, status: "active" });
  if (!trip) throw new ApiError(404, "TRIP_NOT_FOUND", "The active trip was not found.");
  if (await Delivery.exists({ trip: trip.id, status: { $ne: "cancelled" } })) {
    throw new ApiError(409, "TRIP_HAS_DELIVERY", "A trip with an accepted delivery cannot be edited.");
  }
  const input = req.validated.body;
  if (input.departure) trip.departure = await buildTripArea(input.departure);
  if (input.arrival === null) trip.arrival = undefined;
  else if (input.arrival) trip.arrival = await buildTripArea(input.arrival);
  if (input.departureAt) trip.departureAt = input.departureAt;
  if (input.shift) trip.shift = input.shift;
  await trip.save();
  await trip.populate(tripPopulate);
  res.json({ success: true, data: { trip } });
};

const cancelTrip = async (req, res) => {
  const trip = await DriverTrip.findOne({ _id: req.params.tripId, driver: req.user.id, status: "active" });
  if (!trip) throw new ApiError(404, "TRIP_NOT_FOUND", "The active trip was not found.");
  if (await Delivery.exists({ trip: trip.id, status: { $in: ["accepted", "picked_up", "in_transit", "arrived"] } })) {
    throw new ApiError(409, "TRIP_HAS_ACTIVE_DELIVERY", "A trip with an active delivery cannot be cancelled.");
  }
  trip.status = "cancelled";
  await trip.save();
  res.status(204).send();
};

const listMatches = async (req, res) => {
  const trip = await DriverTrip.findOne({ _id: req.params.tripId, driver: req.user.id, status: "active" })
    .populate("vehicle")
    .populate("driver", "lastKnownLocation lastLocationAt");
  if (!trip) throw new ApiError(404, "TRIP_NOT_FOUND", "The active trip was not found.");
  const filter = {
    status: { $in: ["pending", "negotiating"] },
    weightKg: { $lte: trip.vehicle.capacityKg },
    "pickup.wilaya": trip.departure.wilaya,
    $and: [
      requestAvailabilityFilter(),
      requestTimingFilterForTrip(trip.departureAt),
    ],
  };
  if (!trip.vehicle.hasRefrigeration) filter.requiresRefrigeration = { $ne: true };
  if (trip.arrival?.wilaya) filter["destination.wilaya"] = trip.arrival.wilaya;
  const requests = await DeliveryRequest.find(filter)
    .populate("pickup.wilaya", "code nameFr")
    .populate("destination.wilaya", "code nameFr");

  const liveLocationIsFresh =
    trip.driver?.lastKnownLocation &&
    trip.driver.lastLocationAt &&
    Date.now() - new Date(trip.driver.lastLocationAt).getTime() <= 15 * 60 * 1000;
  const matchOrigin = liveLocationIsFresh
    ? trip.driver.lastKnownLocation
    : trip.departure.location;
  const distanceBasis = liveLocationIsFresh ? "live" : "area_center";
  const matches = requests
    .map((item) => ({
      requestId: item.id,
      pickupWilaya: item.pickup.wilaya.nameFr,
      pickupLandmark: item.pickup.address,
      destinationWilaya: item.destination.wilaya.nameFr,
      destinationLandmark: item.destination.address,
      pickupDistanceKm: distanceKm(matchOrigin, item.pickup.location),
      distanceBasis,
      tripDistanceKm: roadDistanceKm(item.pickup.location, item.destination.location),
      weightKg: item.weightKg,
      requiresRefrigeration: item.requiresRefrigeration,
      preferredDate: item.preferredDate,
    }))
    .sort(
      (a, b) =>
        a.pickupDistanceKm - b.pickupDistanceKm ||
        new Date(a.preferredDate).getTime() - new Date(b.preferredDate).getTime(),
    );
  const { page, limit, skip } = getPagination(req.query);
  res.json({
    success: true,
    data: paginated(matches.slice(skip, skip + limit), matches.length, page, limit),
  });
};

const getPriceEstimate = async (req, res) => {
  const { estimate } = await calculatePriceEstimate({
    ...req.validated.body,
    driverId: req.user.id,
  });
  res.json({ success: true, data: { estimate } });
};

module.exports = {
  cancelTrip,
  createTrip,
  getPriceEstimate,
  getTrip,
  listMatches,
  listMyTrips,
  updateTrip,
};
