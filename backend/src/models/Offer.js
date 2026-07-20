const mongoose = require("mongoose");

const offerSchema = new mongoose.Schema(
  {
    deliveryRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryRequest",
      required: true,
      index: true,
    },
    trip: { type: mongoose.Schema.Types.ObjectId, ref: "DriverTrip", required: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    respondsTo: { type: mongoose.Schema.Types.ObjectId, ref: "Offer" },
    amountDA: { type: Number, required: true, min: 1 },
    driverTakeDA: { type: Number, required: true, min: 0 },
    yasgoTakeDA: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "superseded", "expired"],
      default: "pending",
      index: true,
    },
    closedReason: {
      type: String,
      enum: ["participant_declined", "request_cancelled", "competing_offer", "countered"],
    },
    expiresAt: { type: Date, required: true, index: true },
    closedAt: Date,
  },
  { timestamps: true, versionKey: false },
);

offerSchema.index({ deliveryRequest: 1, trip: 1, createdAt: 1 });
offerSchema.index({ status: 1, expiresAt: 1 });

const Offer = mongoose.model("Offer", offerSchema);
module.exports = { Offer };
