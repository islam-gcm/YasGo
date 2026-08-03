const { DriverApplication } = require("../models/DriverApplication");
const { ApiError } = require("../utils/ApiError");

const authorizeRoles =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You do not have permission to perform this action.",
      );
    }
    next();
  };

const requireApprovedDriver = async (req, _res, next) => {
  if (!req.user || req.user.role !== "driver") {
    throw new ApiError(403, "DRIVER_REQUIRED", "A driver account is required.");
  }

  const approved = await DriverApplication.exists({
    driver: req.user.id,
    status: "approved",
  });
  if (!approved) {
    throw new ApiError(
      403,
      "DRIVER_NOT_APPROVED",
      "Driver approval is required.",
    );
  }
  next();
};

const requireOnlineDriver = (req, _res, next) => {
  if (!req.user?.isOnline) {
    throw new ApiError(
      409,
      "DRIVER_OFFLINE",
      "Go online before receiving delivery requests.",
    );
  }
  next();
};

module.exports = { authorizeRoles, requireApprovedDriver, requireOnlineDriver };
