const mongoose = require("mongoose");

const vehicleSchema = new mongoose.Schema(
  {
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    make: { type: String, required: true, trim: true, maxlength: 80 },
    model: { type: String, required: true, trim: true, maxlength: 80 },
    year: { type: Number, required: true, min: 1980 },
    registrationNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    capacityKg: { type: Number, required: true, min: 1 },
    capacityVolumeM3: { type: Number, min: 0.1 },
    hasRefrigeration: { type: Boolean, required: true, default: false },
    carteGriseNumber: { type: String, required: true, trim: true, select: false },
    registrationFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileAsset",
      required: true,
      select: false,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

vehicleSchema.index({ driver: 1, isActive: 1 });

const Vehicle = mongoose.model("Vehicle", vehicleSchema);
module.exports = { Vehicle };
