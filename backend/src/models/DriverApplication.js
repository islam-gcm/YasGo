const mongoose = require("mongoose");

const driverApplicationSchema = new mongoose.Schema(
  {
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      required: true,
    },
    licenceNumber: { type: String, required: true, trim: true },
    licenceIssuedAt: { type: Date, required: true },
    driverLicenseFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileAsset",
      required: true,
    },
    casierJudiciaireNumber: { type: String, required: true, trim: true },
    criminalRecordFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileAsset",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "changes_requested", "rejected"],
      default: "pending",
      index: true,
    },
    requestedDocuments: [
      {
        type: String,
        enum: ["driver_license", "criminal_record", "vehicle_registration"],
      },
    ],
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    decisionNote: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true, versionKey: false },
);

driverApplicationSchema.index({ status: 1, createdAt: -1 });

const DriverApplication = mongoose.model(
  "DriverApplication",
  driverApplicationSchema,
);
module.exports = { DriverApplication };
