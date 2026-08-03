const { Router } = require("express");
const { updateAvailability } = require("../controllers/driverController");
const { authenticate } = require("../middleware/authenticate");
const { requireApprovedDriver } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { driverAvailabilitySchema } = require("../validators/driverValidators");

const driverRouter = Router();

driverRouter.patch(
  "/me/availability",
  authenticate,
  requireApprovedDriver,
  validate(driverAvailabilitySchema),
  updateAvailability,
);

module.exports = { driverRouter };
