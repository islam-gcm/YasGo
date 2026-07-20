const { Router } = require("express");
const { getPriceEstimate } = require("../controllers/driverTripController");
const { authenticate } = require("../middleware/authenticate");
const { requireApprovedDriver } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { priceEstimateSchema } = require("../validators/resourceValidators");

const priceEstimateRouter = Router();
priceEstimateRouter.post("/", authenticate, requireApprovedDriver, validate(priceEstimateSchema), getPriceEstimate);

module.exports = { priceEstimateRouter };
