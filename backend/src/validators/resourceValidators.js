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
    wilayaCode: z
      .string()
      .trim()
      .min(1, "Choose a wilaya.")
      .max(2, "Choose a valid wilaya."),
    address: z
      .string()
      .trim()
      .min(2, "Enter a street or landmark.")
      .max(300, "Street or landmark must not exceed 300 characters."),
    location: point,
  })
  .strict();
const tripArea = z
  .object({
    wilayaCode: z.string().trim().min(1).max(2),
    address: z.string().trim().min(2).max(300).optional(),
    location: point.optional(),
  })
  .strict()
  .transform(({ wilayaCode }) => ({ wilayaCode }));

const maximumVehicleYear = new Date().getFullYear() + 1;

const vehicleFields = {
  make: z.string().trim().min(1, "Enter the vehicle make.").max(80),
  model: z.string().trim().min(1, "Enter the vehicle model.").max(80),
  year: z
    .number({ error: "Enter a valid vehicle year." })
    .int("Enter a whole vehicle year.")
    .min(1980, "Vehicle year must be 1980 or newer.")
    .max(maximumVehicleYear, `Vehicle year cannot be later than ${maximumVehicleYear}.`),
  registrationNumber: z
    .string()
    .trim()
    .min(3, "Registration number must contain at least 3 characters.")
    .max(80),
  capacityKg: z
    .number({ error: "Enter the vehicle capacity in kilograms." })
    .positive("Vehicle capacity must be greater than zero.")
    .max(100000),
  capacityVolumeM3: z
    .number({ error: "Enter a valid volume." })
    .positive("Vehicle volume must be greater than zero.")
    .max(1000)
    .optional(),
  hasRefrigeration: z.boolean().default(false),
  carteGriseNumber: z
    .string()
    .trim()
    .min(2, "Carte grise number must contain at least 2 characters.")
    .max(100),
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
    hasRefrigeration: z.boolean().optional(),
    carteGriseNumber: vehicleFields.carteGriseNumber.optional(),
    vehicleRegistrationFileId:
      vehicleFields.vehicleRegistrationFileId.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required.",
  );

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
    lengthCm: z.number().positive("Enter a length greater than zero.").max(10000),
    widthCm: z.number().positive("Enter a width greater than zero.").max(10000),
    heightCm: z.number().positive("Enter a height greater than zero.").max(10000),
  })
  .strict();

const currentOrFutureDate = (message) =>
  z.coerce.date().refine(
    (value) => value.getTime() >= Math.floor(Date.now() / 60000) * 60000,
    message,
  );

const deliveryRequestFields = {
  pickup: stop,
  destination: stop,
  productDescription: z
    .string()
    .trim()
    .min(3, "Describe what is being delivered.")
    .max(1000, "Description must not exceed 1000 characters."),
  category: z
    .string()
    .trim()
    .min(2, "Choose a package category.")
    .max(80),
  weightKg: z
    .number()
    .positive("Enter a weight greater than zero.")
    .max(100000),
  dimensions,
  requiresRefrigeration: z.boolean().default(false),
  imageFileId: objectId.optional(),
  publicationMode: z.enum(["now", "scheduled"]).default("scheduled"),
  preferredDate: currentOrFutureDate("Pickup time cannot be in the past."),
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
    requiresRefrigeration: z.boolean().optional(),
    imageFileId: objectId.nullable().optional(),
    preferredDate: currentOrFutureDate(
      "Pickup time cannot be in the past.",
    ).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required.",
  );

const tripSchema = z
  .object({
    vehicleId: z.string().regex(/^[a-f\d]{24}$/i, "Choose an active vehicle."),
    departure: tripArea,
    arrival: tripArea.optional(),
    departureAt: currentOrFutureDate(
      "Departure time cannot be in the past.",
    ),
    shift: z.enum(["day", "night"]),
  })
  .strict();

const updateTripSchema = z
  .object({
    departure: tripArea.optional(),
    arrival: tripArea.nullable().optional(),
    departureAt: currentOrFutureDate(
      "Departure time cannot be in the past.",
    ).optional(),
    shift: z.enum(["day", "night"]).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required.",
  );

const priceEstimateSchema = z
  .object({ requestId: objectId, tripId: objectId })
  .strict();
const initialOfferSchema = z
  .object({ tripId: objectId, amountDA: z.number().int().positive() })
  .strict();
const counterofferSchema = z
  .object({ amountDA: z.number().int().positive() })
  .strict();
const offerDecisionSchema = z
  .object({
    status: z.enum(["accepted", "declined"]),
    closedReason: z.literal("participant_declined").optional(),
  })
  .strict();
const deliveryStatusSchema = z
  .object({
    status: z.enum([
      "picked_up",
      "in_transit",
      "arrived",
      "delivered",
      "cancelled",
    ]),
  })
  .strict();
const locationUpdateSchema = z
  .object({
    location: point,
    accuracyMeters: z.number().min(0).max(1000),
    recordedAt: z.coerce.date(),
  })
  .strict();
const reviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict();
const applicationDecisionSchema = z
  .object({
    status: z.enum(["approved", "changes_requested", "rejected"]),
    decisionNote: z.string().trim().min(2).max(1000),
    requestedDocuments: z
      .array(
        z.enum(["driver_license", "criminal_record", "vehicle_registration"]),
      )
      .max(3)
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.status === "changes_requested" &&
      !value.requestedDocuments?.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["requestedDocuments"],
        message: "Select at least one document that needs a clearer upload.",
      });
    }
  });
const accountStatusSchema = z
  .object({
    status: z.enum(["active", "inactive", "blocked"]),
    reason: z.string().trim().min(2).max(500),
  })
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
