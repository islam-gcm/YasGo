const { Router } = require("express");
const {
  createCounteroffer,
  decideOffer,
  getOffer,
  getOfferPriceRange,
  listMyOffers,
} = require("../controllers/offerController");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const { counterofferSchema, offerDecisionSchema } = require("../validators/resourceValidators");

const offerRouter = Router();
offerRouter.use(authenticate);
offerRouter.get("/me", listMyOffers);
offerRouter.get("/:offerId/price-range", getOfferPriceRange);
offerRouter.get("/:offerId", getOffer);
offerRouter.post("/:offerId/counteroffers", validate(counterofferSchema), createCounteroffer);
offerRouter.patch("/:offerId", validate(offerDecisionSchema), decideOffer);

module.exports = { offerRouter };
