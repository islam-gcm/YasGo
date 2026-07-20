const crypto = require("node:crypto");

const generateSecureToken = (bytes = 48) => crypto.randomBytes(bytes).toString("base64url");

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

module.exports = { generateSecureToken, hashToken };
