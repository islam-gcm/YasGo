const { Delivery } = require("../models/Delivery");
const { DriverTrip } = require("../models/DriverTrip");
const { Vehicle } = require("../models/Vehicle");
const { ApiError } = require("../utils/ApiError");
const { findOwnedFile } = require("../services/resourceService");

const serializeVehicle = (vehicle) => ({
  id: vehicle.id,
  make: vehicle.make,
  model: vehicle.model,
  year: vehicle.year,
  registrationNumber: vehicle.registrationNumber,
  capacityKg: vehicle.capacityKg,
  capacityVolumeM3: vehicle.capacityVolumeM3 ?? null,
  hasRefrigeration: vehicle.hasRefrigeration,
  isActive: vehicle.isActive,
  createdAt: vehicle.createdAt,
  updatedAt: vehicle.updatedAt,
});

const createVehicle = async (req, res) => {
  const input = req.validated.body;
  await findOwnedFile(req.user.id, input.vehicleRegistrationFileId, "vehicle_registration");
  const vehicle = await Vehicle.create({
    driver: req.user.id,
    make: input.make,
    model: input.model,
    year: input.year,
    registrationNumber: input.registrationNumber,
    capacityKg: input.capacityKg,
    capacityVolumeM3: input.capacityVolumeM3,
    hasRefrigeration: input.hasRefrigeration,
    carteGriseNumber: input.carteGriseNumber,
    registrationFile: input.vehicleRegistrationFileId,
  });
  res.status(201).json({ success: true, data: { vehicle: serializeVehicle(vehicle) } });
};

const listMyVehicles = async (req, res) => {
  const vehicles = await Vehicle.find({ driver: req.user.id, isActive: true }).sort({ createdAt: -1 });
  res.json({ success: true, data: { vehicles: vehicles.map(serializeVehicle) } });
};

const getVehicle = async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.vehicleId);
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "The vehicle was not found.");
  if (!vehicle.driver.equals(req.user.id) && req.user.role !== "admin") {
    throw new ApiError(403, "VEHICLE_FORBIDDEN", "You cannot access this vehicle.");
  }
  res.json({ success: true, data: { vehicle: serializeVehicle(vehicle) } });
};

const updateVehicle = async (req, res) => {
  const vehicle = await Vehicle.findOne({ _id: req.params.vehicleId, driver: req.user.id });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "The vehicle was not found.");
  const input = req.validated.body;
  if (input.vehicleRegistrationFileId) {
    await findOwnedFile(req.user.id, input.vehicleRegistrationFileId, "vehicle_registration");
    vehicle.registrationFile = input.vehicleRegistrationFileId;
  }
  const fieldMap = ["make", "model", "year", "registrationNumber", "capacityKg", "capacityVolumeM3", "hasRefrigeration", "carteGriseNumber"];
  for (const field of fieldMap) if (input[field] !== undefined) vehicle[field] = input[field];
  await vehicle.save();
  res.json({ success: true, data: { vehicle: serializeVehicle(vehicle) } });
};

const deactivateVehicle = async (req, res) => {
  const vehicle = await Vehicle.findOne({ _id: req.params.vehicleId, driver: req.user.id, isActive: true });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "The active vehicle was not found.");
  const tripIds = await DriverTrip.find({ vehicle: vehicle.id }).distinct("_id");
  const activeDelivery = await Delivery.exists({
    trip: { $in: tripIds },
    status: { $in: ["accepted", "picked_up", "in_transit", "arrived"] },
  });
  if (activeDelivery) {
    throw new ApiError(409, "VEHICLE_IN_ACTIVE_DELIVERY", "This vehicle is assigned to an active delivery.");
  }
  vehicle.isActive = false;
  await vehicle.save();
  res.status(204).send();
};

module.exports = { createVehicle, deactivateVehicle, getVehicle, listMyVehicles, updateVehicle };
