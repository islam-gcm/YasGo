const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { FileAsset } = require("../models/FileAsset");
const { ApiError } = require("../utils/ApiError");

const publicPurposes = new Set(["avatar", "vehicle_image", "product_image"]);
const driverPurposes = new Set(["vehicle_image", "driver_license", "criminal_record", "vehicle_registration"]);
const allowedPurposes = new Set([...publicPurposes, ...driverPurposes]);
const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const documentMimeTypes = new Set([...imageMimeTypes, "application/pdf"]);
const extensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const storageDirectory = () => path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads");

const serializeFile = (file) => ({
  id: file.id,
  purpose: file.purpose,
  mimeType: file.mimeType,
  sizeBytes: file.sizeBytes,
  visibility: file.visibility,
  url: `/api/v1/uploads/${file.id}`,
  createdAt: file.createdAt,
});

const uploadFile = async (req, res) => {
  const { purpose } = req.body;
  if (!allowedPurposes.has(purpose)) {
    throw new ApiError(422, "INVALID_UPLOAD_PURPOSE", "The upload purpose is invalid.");
  }
  if (!req.file) throw new ApiError(422, "FILE_REQUIRED", "A file is required.");
  if (driverPurposes.has(purpose) && req.user.role !== "driver") {
    throw new ApiError(403, "DRIVER_FILE_FORBIDDEN", "This upload purpose is only for drivers.");
  }

  const allowedMimeTypes = publicPurposes.has(purpose) ? imageMimeTypes : documentMimeTypes;
  if (!allowedMimeTypes.has(req.file.mimetype)) {
    throw new ApiError(422, "INVALID_FILE_TYPE", "The selected file type is not allowed.");
  }
  if (publicPurposes.has(purpose) && req.file.size > 5 * 1024 * 1024) {
    throw new ApiError(413, "FILE_TOO_LARGE", "Images must not exceed 5 MB.");
  }

  const storageKey = `${crypto.randomUUID()}${extensions[req.file.mimetype]}`;
  const directory = storageDirectory();
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, storageKey), req.file.buffer, { flag: "wx" });

  try {
    const file = await FileAsset.create({
      owner: req.user.id,
      storageKey,
      originalName: path.basename(req.file.originalname),
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      purpose,
      visibility: publicPurposes.has(purpose) ? "public" : "private",
    });
    res.status(201).json({ success: true, data: { file: serializeFile(file) } });
  } catch (error) {
    await fs.unlink(path.join(directory, storageKey)).catch(() => {});
    throw error;
  }
};

const readFile = async (req, res) => {
  const file = await FileAsset.findById(req.params.fileId).select("+storageKey");
  if (!file) throw new ApiError(404, "FILE_NOT_FOUND", "The file was not found.");

  const isOwner = req.user && file.owner.equals(req.user.id);
  if (file.visibility === "private" && !isOwner && req.user?.role !== "admin") {
    throw new ApiError(403, "FILE_FORBIDDEN", "You cannot access this private file.");
  }

  const filePath = path.join(storageDirectory(), file.storageKey);
  try {
    await fs.access(filePath);
  } catch {
    throw new ApiError(404, "FILE_CONTENT_NOT_FOUND", "The stored file content was not found.");
  }

  // Uploaded public media is rendered by the web client, which may be hosted on
  // a different origin from the API. Override Helmet's same-origin default while
  // retaining the authorization checks above for private files.
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  res.type(file.mimeType).sendFile(filePath, { dotfiles: "allow" });
};

module.exports = { readFile, uploadFile };
