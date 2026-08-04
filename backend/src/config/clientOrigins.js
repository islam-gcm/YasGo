const defaultOrigin = "http://localhost:5173";

const normalizeOrigin = (value) => value.trim().replace(/\/+$/, "");

const getClientOrigins = () => {
  const configured = (process.env.CLIENT_ORIGIN || defaultOrigin)
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);
  return configured.length ? configured : [defaultOrigin];
};

const getPrimaryClientOrigin = () => getClientOrigins()[0];

const clientOriginMiddleware = (requestOrigin, callback) => {
  if (!requestOrigin) return callback(null, true);
  return callback(
    null,
    getClientOrigins().includes(normalizeOrigin(requestOrigin))
      ? normalizeOrigin(requestOrigin)
      : false,
  );
};

module.exports = {
  clientOriginMiddleware,
  getClientOrigins,
  getPrimaryClientOrigin,
};
