const { Router } = require("express");
const { getProfile, listProfileReviews } = require("../controllers/profileController");

const profileRouter = Router();
profileRouter.get("/:accountId", getProfile);
profileRouter.get("/:accountId/reviews", listProfileReviews);

module.exports = { profileRouter };
