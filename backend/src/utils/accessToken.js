const jwt = require("jsonwebtoken");

const TOKEN_ISSUER = "yasgo-api";
const TOKEN_AUDIENCE = "yasgo-web";
const accessTokenSecret = process.env.ACCESS_TOKEN_SECRET;

if (!accessTokenSecret) {
  throw new Error("ACCESS_TOKEN_SECRET is missing from .env");
}

const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: user.id,
      role: user.role,
      ver: user.authVersion,
      type: "access",
    },
    accessTokenSecret,
    {
      expiresIn: process.env.ACCESS_TOKEN_TTL || "15m",
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
    },
  );

const verifyAccessToken = (token) =>
  jwt.verify(token, accessTokenSecret, {
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
  });

module.exports = { signAccessToken, verifyAccessToken };
