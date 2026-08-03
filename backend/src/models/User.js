const mongoose = require("mongoose");
const { geoPointSchema } = require("./sharedSchemas");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    passwordChangedAt: Date,
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
    authVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    role: {
      type: String,
      enum: ["user", "driver", "admin"],
      required: true,
    },
    avatarFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileAsset",
    },
    status: {
      type: String,
      enum: ["active", "inactive", "blocked"],
      default: "active",
      index: true,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    availabilityChangedAt: Date,
    lastKnownLocation: { type: geoPointSchema },
    lastLocationAt: Date,
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    completedDeliveries: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

userSchema.set("toJSON", {
  transform: (_document, value) => {
    delete value.passwordHash;
    delete value.passwordResetTokenHash;
    delete value.passwordResetExpiresAt;
    delete value.authVersion;
    return value;
  },
});

const User = mongoose.model("User", userSchema);

module.exports = { User };
