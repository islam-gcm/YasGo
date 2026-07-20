const { DeliveryRequest } = require("../models/DeliveryRequest");
const { DriverTrip } = require("../models/DriverTrip");
const { ApiError } = require("../utils/ApiError");
const { roadDistanceKm } = require("../utils/geo");

const makeFactors = {
  mercedes: 1.08,
  iveco: 1.06,
  volkswagen: 1.04,
  renault: 1,
  peugeot: 1,
  citroen: 1,
};

const roundToHundred = (amount) => Math.max(500, Math.round(amount / 100) * 100);

const calculatePriceEstimate = async ({ requestId, tripId, driverId }) => {
  const [deliveryRequest, trip] = await Promise.all([
    DeliveryRequest.findById(requestId),
    DriverTrip.findOne({ _id: tripId, driver: driverId, status: "active" }).populate("vehicle"),
  ]);

  if (!deliveryRequest || !["pending", "negotiating"].includes(deliveryRequest.status)) {
    throw new ApiError(404, "REQUEST_NOT_AVAILABLE", "The delivery request is not available.");
  }
  if (!trip || !trip.vehicle?.isActive) {
    throw new ApiError(404, "TRIP_NOT_AVAILABLE", "The active driver trip was not found.");
  }
  if (deliveryRequest.weightKg > trip.vehicle.capacityKg) {
    throw new ApiError(409, "VEHICLE_CAPACITY_EXCEEDED", "The product exceeds the vehicle capacity.");
  }

  const distanceKm = roadDistanceKm(
    deliveryRequest.pickup.location,
    deliveryRequest.destination.location,
  );
  const vehicleAge = Math.max(0, new Date().getFullYear() - trip.vehicle.year);
  const capacityFactor = 1 + Math.min(trip.vehicle.capacityKg, 5000) / 10000;
  const ageFactor = Math.max(0.9, 1.08 - vehicleAge * 0.01);
  const makeFactor = makeFactors[trip.vehicle.make.toLowerCase()] || 1.02;
  const shiftFactor = trip.shift === "night" ? 1.15 : 1;
  const base = Math.max(500, distanceKm * 15);
  const minimum = roundToHundred(base * capacityFactor * ageFactor * makeFactor * shiftFactor);
  const maximum = roundToHundred(minimum * 1.25);

  return {
    estimate: {
      currency: "DA",
      minimum,
      maximum,
      factors: {
        distanceKm,
        shift: trip.shift,
        vehicleMake: trip.vehicle.make,
        vehicleYear: trip.vehicle.year,
        capacityKg: trip.vehicle.capacityKg,
      },
    },
    deliveryRequest,
    trip,
  };
};

const splitAmount = (amountDA) => {
  const yasgoTakeDA = Math.round(amountDA * 0.2);
  return { amountDA, driverTakeDA: amountDA - yasgoTakeDA, yasgoTakeDA };
};

module.exports = { calculatePriceEstimate, splitAmount };
