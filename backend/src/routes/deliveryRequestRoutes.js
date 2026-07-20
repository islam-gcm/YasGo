const { Router } = require("express");
const {
  cancelDeliveryRequest,
  createDeliveryRequest,
  getDeliveryRequest,
  listMyDeliveryRequests,
  updateDeliveryRequest,
} = require("../controllers/deliveryRequestController");
const { createInitialOffer, listRequestOffers } = require("../controllers/offerController");
const { authenticate } = require("../middleware/authenticate");
const { authorizeRoles, requireApprovedDriver } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const {
  deliveryRequestSchema,
  initialOfferSchema,
  updateDeliveryRequestSchema,
} = require("../validators/resourceValidators");

const deliveryRequestRouter = Router();
deliveryRequestRouter.use(authenticate);
deliveryRequestRouter.post("/", authorizeRoles("user"), validate(deliveryRequestSchema), createDeliveryRequest);
deliveryRequestRouter.get("/me", authorizeRoles("user"), listMyDeliveryRequests);
deliveryRequestRouter.post(
  "/:requestId/offers",
  requireApprovedDriver,
  validate(initialOfferSchema),
  createInitialOffer,
);
deliveryRequestRouter.get("/:requestId/offers", listRequestOffers);
deliveryRequestRouter.get("/:requestId", getDeliveryRequest);
deliveryRequestRouter.patch(
  "/:requestId",
  authorizeRoles("user"),
  validate(updateDeliveryRequestSchema),
  updateDeliveryRequest,
);
deliveryRequestRouter.delete("/:requestId", authorizeRoles("user"), cancelDeliveryRequest);

module.exports = { deliveryRequestRouter };
