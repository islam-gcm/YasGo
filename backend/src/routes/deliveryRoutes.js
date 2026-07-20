const { Router } = require("express");
const {
  getDelivery,
  getLatestLocation,
  listLocationHistory,
  listMyDeliveries,
  publishLocation,
  updateDeliveryStatus,
} = require("../controllers/deliveryController");
const { createReview } = require("../controllers/reviewController");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const {
  deliveryStatusSchema,
  locationUpdateSchema,
  reviewSchema,
} = require("../validators/resourceValidators");

const deliveryRouter = Router();
deliveryRouter.use(authenticate);
deliveryRouter.get("/me", listMyDeliveries);
deliveryRouter.get("/:deliveryId", getDelivery);
deliveryRouter.patch("/:deliveryId", validate(deliveryStatusSchema), updateDeliveryStatus);
deliveryRouter.post(
  "/:deliveryId/location-updates",
  validate(locationUpdateSchema),
  publishLocation,
);
deliveryRouter.get("/:deliveryId/location-updates/latest", getLatestLocation);
deliveryRouter.get("/:deliveryId/location-updates", listLocationHistory);
deliveryRouter.post("/:deliveryId/reviews", validate(reviewSchema), createReview);

module.exports = { deliveryRouter };
