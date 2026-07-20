const mongoose = require("mongoose");

const deliverySchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryRequest",
      required: true,
      unique: true,
    },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    trip: { type: mongoose.Schema.Types.ObjectId, ref: "DriverTrip", required: true },
    acceptedOffer: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", required: true },
    status: {
      type: String,
      enum: ["accepted", "picked_up", "in_transit", "arrived", "delivered", "cancelled"],
      default: "accepted",
      index: true,
    },
    arrivalRadiusMeters: { type: Number, default: 500, min: 100, max: 2000 },
    pickedUpAt: Date,
    arrivedAt: Date,
    deliveredAt: Date,
    cancelledAt: Date,
  },
  { timestamps: true, versionKey: false },
);

deliverySchema.index({ driver: 1, status: 1 });
deliverySchema.index({ sender: 1, status: 1 });

const Delivery = mongoose.model("Delivery", deliverySchema);
module.exports = { Delivery };
