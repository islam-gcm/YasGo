const { Router } = require("express");
const { readFile, uploadFile } = require("../controllers/uploadController");
const { authenticate, optionalAuthenticate } = require("../middleware/authenticate");
const { uploadSingle } = require("../middleware/upload");

const uploadRouter = Router();
uploadRouter.post("/", authenticate, uploadSingle, uploadFile);
uploadRouter.get("/:fileId", optionalAuthenticate, readFile);

module.exports = { uploadRouter };
