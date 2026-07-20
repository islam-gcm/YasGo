const { Delivery } = require("../models/Delivery");
const { DeliveryRequest } = require("../models/DeliveryRequest");
const { DriverTrip } = require("../models/DriverTrip");
const { Vehicle } = require("../models/Vehicle");
const { ApiError } = require("../utils/ApiError");
const { distanceKm, roadDistanceKm } = require("../utils/geo");
const { getPagination, paginated } = require("../utils/pagination");
const { calculatePriceEstimate } = require("../services/pricingService");
const { buildStop } = require("../services/resourceService");

const tripPopulate = [
  { path: "vehicle", select: "make model year registrationNumber capacityKg capacityVolumeM3 isActive" },
  { path: "departure.wilaya", select: "code nameAr nameFr center" },
  { path: "arrival.wilaya", select: "code nameAr nameFr center" },
];

const createTrip = async (req, res) => {
  const input = req.validated.body;
  const vehicle = await Vehicle.findOne({ _id: input.vehicleId, driver: req.user.id, isActive: true });
  if (!vehicle) throw new ApiError(400, "INVALID_VEHICLE", "An active vehicle owned by the driver is required.");
  const departure = await buildStop(input.departure);
  const arrival = input.arrival ? await buildStop(input.arrival) : undefined;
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
  if (input.departure) trip.departure = await buildStop(input.departure);
  if (input.arrival === null) trip.arrival = undefined;
  else if (input.arrival) trip.arrival = await buildStop(input.arrival);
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
  const trip = await DriverTrip.findOne({ _id: req.params.tripId, driver: req.user.id, status: "active" }).populate("vehicle");
  if (!trip) throw new ApiError(404, "TRIP_NOT_FOUND", "The active trip was not found.");
  const filter = {
    status: { $in: ["pending", "negotiating"] },
    weightKg: { $lte: trip.vehicle.capacityKg },
  };
  if (trip.arrival?.wilaya) filter["destination.wilaya"] = trip.arrival.wilaya;
  const requests = await DeliveryRequest.find(filter)
    .populate("pickup.wilaya", "code nameFr")
    .populate("destination.wilaya", "code nameFr");

  const matches = requests
    .map((item) => ({
      requestId: item.id,
      pickupWilaya: item.pickup.wilaya.nameFr,
      destinationWilaya: item.destination.wilaya.nameFr,
      pickupDistanceKm: distanceKm(trip.departure.location, item.pickup.location),
      tripDistanceKm: roadDistanceKm(item.pickup.location, item.destination.location),
      weightKg: item.weightKg,
      preferredDate: item.preferredDate,
    }))
    .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm);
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
