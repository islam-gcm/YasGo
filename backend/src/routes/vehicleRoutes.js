const { Router } = require("express");
const {
  createVehicle,
  deactivateVehicle,
  getVehicle,
  listMyVehicles,
  updateVehicle,
} = require("../controllers/vehicleController");
const { authenticate } = require("../middleware/authenticate");
const { authorizeRoles } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { updateVehicleSchema, vehicleSchema } = require("../validators/resourceValidators");

const vehicleRouter = Router();
vehicleRouter.use(authenticate);
vehicleRouter.post("/", authorizeRoles("driver"), validate(vehicleSchema), createVehicle);
vehicleRouter.get("/me", authorizeRoles("driver"), listMyVehicles);
vehicleRouter.get("/:vehicleId", getVehicle);
vehicleRouter.patch("/:vehicleId", authorizeRoles("driver"), validate(updateVehicleSchema), updateVehicle);
vehicleRouter.delete("/:vehicleId", authorizeRoles("driver"), deactivateVehicle);

module.exports = { vehicleRouter };
