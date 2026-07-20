const mongoose = require("mongoose");
const { geoPointSchema } = require("./sharedSchemas");

const locationUpdateSchema = new mongoose.Schema(
  {
    delivery: { type: mongoose.Schema.Types.ObjectId, ref: "Delivery", required: true, index: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    location: { type: geoPointSchema, required: true },
    accuracyMeters: { type: Number, required: true, min: 0, max: 1000 },
    recordedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true, versionKey: false },
);

locationUpdateSchema.index({ location: "2dsphere" });
locationUpdateSchema.index({ delivery: 1, recordedAt: -1 });

const LocationUpdate = mongoose.model("LocationUpdate", locationUpdateSchema);
module.exports = { LocationUpdate };
