const mongoose = require("mongoose");

const fileAssetSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      maxlength: 100,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    purpose: {
      type: String,
      required: true,
      enum: [
        "avatar",
        "vehicle_image",
        "product_image",
        "driver_license",
        "criminal_record",
        "vehicle_registration",
      ],
    },
    visibility: {
      type: String,
      required: true,
      enum: ["public", "private"],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

fileAssetSchema.index({ owner: 1, purpose: 1 });

const FileAsset = mongoose.model("FileAsset", fileAssetSchema);

module.exports = { FileAsset };
