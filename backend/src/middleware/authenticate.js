const { User } = require("../models/User");
const { ApiError } = require("../utils/ApiError");
const { verifyAccessToken } = require("../utils/accessToken");

const loadUserFromToken = async (token) => {
  let payload;
  try {
    payload = verifyAccessToken(token);
    if (payload.type !== "access") throw new Error("Unexpected token type");
  } catch {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "The access token is invalid or expired.");
  }

  const user = await User.findById(payload.sub);
  if (!user || user.status !== "active" || user.authVersion !== payload.ver) {
    throw new ApiError(401, "SESSION_INVALIDATED", "The session is no longer valid.");
  }

  return { payload, user };
};

const authenticate = async (req, _res, next) => {
  const authorization = req.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;

  if (!token) {
    throw new ApiError(401, "AUTHENTICATION_REQUIRED", "A valid access token is required.");
  }

  const { payload, user } = await loadUserFromToken(token);
  req.user = user;
  req.auth = payload;
  next();
};

const optionalAuthenticate = async (req, _res, next) => {
  const authorization = req.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!token) return next();

  const { payload, user } = await loadUserFromToken(token);
  req.user = user;
  req.auth = payload;
  return next();
};

module.exports = { authenticate, optionalAuthenticate };
