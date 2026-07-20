const { z } = require("zod");

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier.");
const point = z
  .object({
    type: z.literal("Point"),
    coordinates: z.tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
    ]),
  })
  .strict();
const stop = z
  .object({
    wilayaCode: z.string().trim().min(1).max(2),
    address: z.string().trim().min(2).max(300),
    location: point,
  })
  .strict();

const vehicleFields = {
  make: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(80),
  year: z.number().int().min(1980).max(new Date().getFullYear()),
  registrationNumber: z.string().trim().min(3).max(80),
  capacityKg: z.number().positive().max(100000),
  capacityVolumeM3: z.number().positive().max(1000).optional(),
  carteGriseNumber: z.string().trim().min(2).max(100),
  vehicleRegistrationFileId: objectId,
};

const vehicleSchema = z.object(vehicleFields).strict();
const updateVehicleSchema = z
  .object({
    make: vehicleFields.make.optional(),
    model: vehicleFields.model.optional(),
    year: vehicleFields.year.optional(),
    registrationNumber: vehicleFields.registrationNumber.optional(),
    capacityKg: vehicleFields.capacityKg.optional(),
    capacityVolumeM3: vehicleFields.capacityVolumeM3,
    carteGriseNumber: vehicleFields.carteGriseNumber.optional(),
    vehicleRegistrationFileId: vehicleFields.vehicleRegistrationFileId.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "At least one field is required.");

const driverApplicationSchema = z
  .object({
    vehicleId: objectId,
    licenceNumber: z.string().trim().min(2).max(100),
    licenceIssuedAt: z.coerce.date(),
    driverLicenseFileId: objectId,
    casierJudiciaireNumber: z.string().trim().min(2).max(100),
    criminalRecordFileId: objectId,
  })
  .strict();

const dimensions = z
  .object({
    lengthCm: z.number().positive().max(10000),
    widthCm: z.number().positive().max(10000),
    heightCm: z.number().positive().max(10000),
  })
  .strict();

const deliveryRequestFields = {
  pickup: stop,
  destination: stop,
  productDescription: z.string().trim().min(3).max(1000),
  category: z.string().trim().min(2).max(80),
  weightKg: z.number().positive().max(100000),
  dimensions,
  imageFileId: objectId.optional(),
  preferredDate: z.coerce.date(),
};

const deliveryRequestSchema = z.object(deliveryRequestFields).strict();
const updateDeliveryRequestSchema = z
  .object({
    pickup: stop.optional(),
    destination: stop.optional(),
    productDescription: deliveryRequestFields.productDescription.optional(),
    category: deliveryRequestFields.category.optional(),
    weightKg: deliveryRequestFields.weightKg.optional(),
    dimensions: dimensions.optional(),
    imageFileId: objectId.nullable().optional(),
    preferredDate: z.coerce.date().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "At least one field is required.");

const tripSchema = z
  .object({
    vehicleId: objectId,
    departure: stop,
    arrival: stop.optional(),
    departureAt: z.coerce.date(),
    shift: z.enum(["day", "night"]),
  })
  .strict();

const updateTripSchema = z
  .object({
    departure: stop.optional(),
    arrival: stop.nullable().optional(),
    departureAt: z.coerce.date().optional(),
    shift: z.enum(["day", "night"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "At least one field is required.");

const priceEstimateSchema = z.object({ requestId: objectId, tripId: objectId }).strict();
const initialOfferSchema = z.object({ tripId: objectId, amountDA: z.number().int().positive() }).strict();
const counterofferSchema = z.object({ amountDA: z.number().int().positive() }).strict();
const offerDecisionSchema = z
  .object({
    status: z.enum(["accepted", "declined"]),
    closedReason: z.literal("participant_declined").optional(),
  })
  .strict();
const deliveryStatusSchema = z
  .object({ status: z.enum(["picked_up", "in_transit", "arrived", "delivered", "cancelled"]) })
  .strict();
const locationUpdateSchema = z
  .object({
    location: point,
    accuracyMeters: z.number().min(0).max(1000),
    recordedAt: z.coerce.date(),
  })
  .strict();
const reviewSchema = z
  .object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() })
  .strict();
const applicationDecisionSchema = z
  .object({ status: z.enum(["approved", "rejected"]), decisionNote: z.string().trim().min(2).max(1000) })
  .strict();
const accountStatusSchema = z
  .object({ status: z.enum(["active", "inactive", "blocked"]), reason: z.string().trim().min(2).max(500) })
  .strict();

module.exports = {
  accountStatusSchema,
  applicationDecisionSchema,
  counterofferSchema,
  deliveryRequestSchema,
  deliveryStatusSchema,
  driverApplicationSchema,
  initialOfferSchema,
  locationUpdateSchema,
  offerDecisionSchema,
  priceEstimateSchema,
  reviewSchema,
  tripSchema,
  updateDeliveryRequestSchema,
  updateTripSchema,
  updateVehicleSchema,
  vehicleSchema,
};
