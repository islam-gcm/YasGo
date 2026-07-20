const { Router } = require("express");
const { getWilaya, listWilayas } = require("../controllers/wilayaController");

const wilayaRouter = Router();
wilayaRouter.get("/", listWilayas);
wilayaRouter.get("/:code", getWilaya);

module.exports = { wilayaRouter };
