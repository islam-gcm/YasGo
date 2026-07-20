const { Router } = require("express");
const {
  getMyApplication,
  submitApplication,
  updateMyApplication,
} = require("../controllers/driverApplicationController");
const { authenticate } = require("../middleware/authenticate");
const { authorizeRoles } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { driverApplicationSchema } = require("../validators/resourceValidators");

const driverApplicationRouter = Router();
driverApplicationRouter.use(authenticate, authorizeRoles("driver"));
driverApplicationRouter.post("/", validate(driverApplicationSchema), submitApplication);
driverApplicationRouter.get("/me", getMyApplication);
driverApplicationRouter.patch("/me", validate(driverApplicationSchema), updateMyApplication);

module.exports = { driverApplicationRouter };
