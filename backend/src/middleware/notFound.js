const { ApiError } = require("../utils/ApiError");

const notFound = (req, _res, next) => {
  next(new ApiError(404, "ROUTE_NOT_FOUND", `Route ${req.method} ${req.path} was not found.`));
};

module.exports = { notFound };
