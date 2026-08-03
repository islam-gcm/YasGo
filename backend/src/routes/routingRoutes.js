const { Router } = require("express");
const { z } = require("zod");
const { getDrivingRoute } = require("../controllers/routingController");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");

const longitude = z.coerce.number().min(-180).max(180);
const latitude = z.coerce.number().min(-90).max(90);
const drivingRouteQuery = z
  .object({
    fromLng: longitude,
    fromLat: latitude,
    toLng: longitude,
    toLat: latitude,
  })
  .strict();

const routingRouter = Router();
routingRouter.use(authenticate);
routingRouter.get(
  "/driving",
  validate(drivingRouteQuery, "query"),
  getDrivingRoute,
);

module.exports = { routingRouter };
