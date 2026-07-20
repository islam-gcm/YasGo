const mongoose = require("mongoose");

const refreshSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    familyId: {
      type: String,
      required: true,
      unique: true,
    },
    currentTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    usedTokenHashes: {
      type: [String],
      default: [],
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: Date,
    revokeReason: {
      type: String,
      enum: [
        "logout",
        "reuse_detected",
        "password_changed",
        "password_reset",
        "account_unavailable",
      ],
    },
    lastRotatedAt: Date,
    userAgent: {
      type: String,
      maxlength: 500,
    },
    ipAddress: {
      type: String,
      maxlength: 64,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshSessionSchema.index({ user: 1, revokedAt: 1 });

const RefreshSession = mongoose.model("RefreshSession", refreshSessionSchema);

module.exports = { RefreshSession };
