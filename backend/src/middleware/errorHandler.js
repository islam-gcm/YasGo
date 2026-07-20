const mongoose = require("mongoose");
const multer = require("multer");
const { ApiError } = require("../utils/ApiError");

const normalizeError = (error) => {
  if (error instanceof ApiError) {
    return error;
  }

  if (error?.code === 11000) {
    return new ApiError(409, "DUPLICATE_VALUE", "A unique field is already in use.");
  }

  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === "LIMIT_FILE_SIZE";
    return new ApiError(
      tooLarge ? 413 : 400,
      tooLarge ? "FILE_TOO_LARGE" : "UPLOAD_ERROR",
      tooLarge ? "The file must not exceed 10 MB." : "The file upload is invalid.",
    );
  }

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return new ApiError(400, "INVALID_JSON", "The request body contains invalid JSON.");
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new ApiError(422, "VALIDATION_ERROR", "Stored data validation failed.", details);
  }

  if (error instanceof mongoose.Error.CastError) {
    return new ApiError(400, "INVALID_IDENTIFIER", "The supplied identifier is invalid.");
  }

  return new ApiError(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred.");
};

const errorHandler = (error, _req, res, _next) => {
  const apiError = normalizeError(error);

  if (process.env.NODE_ENV !== "test" && apiError.statusCode >= 500) {
    console.error(error);
  }

  const payload = {
    success: false,
    error: {
      code: apiError.code,
      message: apiError.message,
    },
  };

  if (apiError.details) {
    payload.error.details = apiError.details;
  }

  res.status(apiError.statusCode).json(payload);
};

module.exports = { errorHandler };
