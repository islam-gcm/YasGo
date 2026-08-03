const { Router } = require("express");
const {
  cancelTrip,
  createTrip,
  getTrip,
  listMatches,
  listMyTrips,
  updateTrip,
} = require("../controllers/driverTripController");
const { authenticate } = require("../middleware/authenticate");
const {
  requireApprovedDriver,
  requireOnlineDriver,
} = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const {
  tripSchema,
  updateTripSchema,
} = require("../validators/resourceValidators");

const driverTripRouter = Router();
driverTripRouter.use(authenticate);
driverTripRouter.post(
  "/",
  requireApprovedDriver,
  validate(tripSchema),
  createTrip,
);
driverTripRouter.get("/me", requireApprovedDriver, listMyTrips);
driverTripRouter.get(
  "/:tripId/matches",
  requireApprovedDriver,
  requireOnlineDriver,
  listMatches,
);
driverTripRouter.get("/:tripId", getTrip);
driverTripRouter.patch(
  "/:tripId",
  requireApprovedDriver,
  validate(updateTripSchema),
  updateTrip,
);
driverTripRouter.delete("/:tripId", requireApprovedDriver, cancelTrip);

module.exports = { driverTripRouter };
