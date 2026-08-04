const mongoose = require("mongoose");
const { dimensionsSchema, geoPointSchema } = require("./sharedSchemas");

const stopSchema = new mongoose.Schema(
  {
    wilaya: { type: mongoose.Schema.Types.ObjectId, ref: "Wilaya", required: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    location: { type: geoPointSchema, required: true },
  },
  { _id: false },
);

const deliveryRequestSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    pickup: { type: stopSchema, required: true },
    destination: { type: stopSchema, required: true },
    productDescription: { type: String, required: true, trim: true, maxlength: 1000 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    weightKg: { type: Number, required: true, min: 0.1 },
    dimensions: { type: dimensionsSchema, required: true },
    requiresRefrigeration: { type: Boolean, required: true, default: false },
    imageFile: { type: mongoose.Schema.Types.ObjectId, ref: "FileAsset" },
    preferredDate: { type: Date, required: true },
    publicationMode: {
      type: String,
      enum: ["now", "scheduled"],
      default: "scheduled",
      index: true,
    },
    publishedAt: { type: Date, default: Date.now, index: true },
    matchingExpiresAt: { type: Date, index: true },
    matchingStatus: {
      type: String,
      enum: ["open", "no_drivers"],
      default: "open",
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "negotiating", "accepted", "cancelled"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

deliveryRequestSchema.index({ "pickup.location": "2dsphere" });
deliveryRequestSchema.index({ status: 1, preferredDate: 1 });

const DeliveryRequest = mongoose.model("DeliveryRequest", deliveryRequestSchema);
module.exports = { DeliveryRequest };
