const { DeliveryRequest } = require("../models/DeliveryRequest");
const { DriverTrip } = require("../models/DriverTrip");
const { ApiError } = require("../utils/ApiError");
const { roadDistanceKm } = require("../utils/geo");

const REFRIGERATION_FACTOR = 1.15;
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
  if (deliveryRequest.requiresRefrigeration && !trip.vehicle.hasRefrigeration) {
    throw new ApiError(
      409,
      "REFRIGERATED_VEHICLE_REQUIRED",
      "This delivery request requires a refrigerated vehicle.",
    );
  }

  const distanceKm = roadDistanceKm(
    deliveryRequest.pickup.location,
    deliveryRequest.destination.location,
  );
  const vehicleAge = Math.max(0, new Date().getFullYear() - trip.vehicle.year);
  const capacityFactor = 1 + Math.min(trip.vehicle.capacityKg, 5000) / 10000;
  const ageFactor = Math.max(0.9, 1.08 - vehicleAge * 0.01);
  const shiftFactor = trip.shift === "night" ? 1.15 : 1;
  const refrigerationFactor = deliveryRequest.requiresRefrigeration ? REFRIGERATION_FACTOR : 1;
  const base = Math.max(500, distanceKm * 15);
  const minimum = roundToHundred(
    base * capacityFactor * ageFactor * shiftFactor * refrigerationFactor,
  );
  const maximum = roundToHundred(minimum * 1.25);

  return {
    estimate: {
      currency: "DA",
      minimum,
      maximum,
      factors: {
        distanceKm,
        shift: trip.shift,
        vehicleYear: trip.vehicle.year,
        capacityKg: trip.vehicle.capacityKg,
        requiresRefrigeration: deliveryRequest.requiresRefrigeration,
        vehicleHasRefrigeration: trip.vehicle.hasRefrigeration,
        refrigerationFactor,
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
