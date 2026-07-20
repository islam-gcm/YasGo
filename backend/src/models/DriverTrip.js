const mongoose = require("mongoose");
const { geoPointSchema } = require("./sharedSchemas");

const tripStopSchema = new mongoose.Schema(
  {
    wilaya: { type: mongoose.Schema.Types.ObjectId, ref: "Wilaya", required: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    location: { type: geoPointSchema, required: true },
  },
  { _id: false },
);

const driverTripSchema = new mongoose.Schema(
  {
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: "Vehicle", required: true },
    departure: { type: tripStopSchema, required: true },
    arrival: { type: tripStopSchema },
    departureAt: { type: Date, required: true },
    shift: { type: String, enum: ["day", "night"], required: true },
    status: {
      type: String,
      enum: ["active", "closed", "cancelled"],
      default: "active",
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

driverTripSchema.index({ driver: 1, status: 1 });
driverTripSchema.index({ "departure.location": "2dsphere" });

const DriverTrip = mongoose.model("DriverTrip", driverTripSchema);
module.exports = { DriverTrip };
