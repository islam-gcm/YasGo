const crypto = require("node:crypto");
const mongoose = require("mongoose");
const { RefreshSession } = require("../models/RefreshSession");
const { User } = require("../models/User");
const { ApiError } = require("../utils/ApiError");
const { signAccessToken } = require("../utils/accessToken");
const { generateSecureToken, hashToken } = require("../utils/crypto");

const expirationFromNow = () => {
  const ttlDays = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);
  const milliseconds = ttlDays * 24 * 60 * 60 * 1000;
  return new Date(Date.now() + milliseconds);
};

const buildRawToken = (sessionId) => `${sessionId}.${generateSecureToken()}`;

const parseSessionId = (rawToken) => {
  if (typeof rawToken !== "string") {
    return null;
  }

  const separatorIndex = rawToken.indexOf(".");
  const sessionId = separatorIndex > 0 ? rawToken.slice(0, separatorIndex) : "";
  return mongoose.isValidObjectId(sessionId) ? sessionId : null;
};

const invalidRefreshToken = () =>
  new ApiError(401, "INVALID_REFRESH_TOKEN", "The refresh session is invalid or expired.");

const createRefreshSession = async (user, context) => {
  const sessionId = new mongoose.Types.ObjectId();
  const rawToken = buildRawToken(sessionId.toString());
  const expiresAt = expirationFromNow();

  await RefreshSession.create({
    _id: sessionId,
    user: user.id,
    familyId: crypto.randomUUID(),
    currentTokenHash: hashToken(rawToken),
    expiresAt,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken: rawToken,
    refreshTokenExpiresAt: expiresAt,
  };
};

const rotateRefreshSession = async (rawToken, context) => {
  const sessionId = parseSessionId(rawToken);

  if (!sessionId) {
    throw invalidRefreshToken();
  }

  const presentedHash = hashToken(rawToken);
  const session = await RefreshSession.findById(sessionId).select(
    "+currentTokenHash +usedTokenHashes",
  );

  if (!session || session.expiresAt <= new Date()) {
    throw invalidRefreshToken();
  }

  if (session.usedTokenHashes.includes(presentedHash)) {
    session.revokedAt = session.revokedAt ?? new Date();
    session.revokeReason = "reuse_detected";
    await session.save();
    throw new ApiError(
      401,
      "REFRESH_TOKEN_REUSED",
      "Refresh-token reuse was detected. Sign in again.",
    );
  }

  if (session.revokedAt || session.currentTokenHash !== presentedHash) {
    throw invalidRefreshToken();
  }

  const nextRawToken = buildRawToken(session.id);
  const nextHash = hashToken(nextRawToken);
  const now = new Date();

  const rotatedSession = await RefreshSession.findOneAndUpdate(
    {
      _id: session.id,
      currentTokenHash: presentedHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        currentTokenHash: nextHash,
        lastRotatedAt: now,
        userAgent: context.userAgent,
        ipAddress: context.ipAddress,
      },
      $push: { usedTokenHashes: presentedHash },
    },
    { returnDocument: "after" },
  );

  if (!rotatedSession) {
    const latest = await RefreshSession.findById(session.id).select("+usedTokenHashes");
    if (latest?.usedTokenHashes.includes(presentedHash)) {
      latest.revokedAt = new Date();
      latest.revokeReason = "reuse_detected";
      await latest.save();
      throw new ApiError(
        401,
        "REFRESH_TOKEN_REUSED",
        "Refresh-token reuse was detected. Sign in again.",
      );
    }
    throw invalidRefreshToken();
  }

  const user = await User.findById(rotatedSession.user);

  if (!user || user.status !== "active") {
    rotatedSession.revokedAt = new Date();
    rotatedSession.revokeReason = "account_unavailable";
    await rotatedSession.save();
    throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "This account cannot start a session.");
  }

  return {
    accessToken: signAccessToken(user),
    refreshToken: nextRawToken,
    refreshTokenExpiresAt: rotatedSession.expiresAt,
  };
};

const revokeRefreshSession = async (rawToken, reason = "logout") => {
  const sessionId = parseSessionId(rawToken);
  if (!sessionId) {
    return;
  }

  const presentedHash = hashToken(rawToken);
  await RefreshSession.updateOne(
    {
      _id: sessionId,
      currentTokenHash: presentedHash,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
        revokeReason: reason,
      },
    },
  );
};

const revokeAllUserSessions = async (userId, reason) => {
  await RefreshSession.updateMany(
    { user: userId, revokedAt: null },
    {
      $set: {
        revokedAt: new Date(),
        revokeReason: reason,
      },
    },
  );
};

module.exports = {
  createRefreshSession,
  revokeAllUserSessions,
  revokeRefreshSession,
  rotateRefreshSession,
};
