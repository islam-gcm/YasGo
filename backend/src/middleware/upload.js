const multer = require("multer");

const uploadSingle = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 10 * 1024 * 1024 },
}).single("file");

module.exports = { uploadSingle };
