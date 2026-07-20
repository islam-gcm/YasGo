const { ipKeyGenerator, rateLimit } = require("express-rate-limit");

const developmentMultiplier = process.env.NODE_ENV === "production" ? 1 : 10;
const windowMs = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MINUTES || 15) * 60 * 1000;

const emailAndIpKey = (req) => {
  const ip = ipKeyGenerator(req.ip ?? "127.0.0.1");
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
  return `${ip}:${email}`;
};

const createLimiter = (productionMax, code, keyGenerator) =>
  rateLimit({
    windowMs,
    max: productionMax * developmentMultiplier,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        error: { code, message: "Too many attempts. Try again later." },
      }),
  });

const registerLimiter = createLimiter(
  Number(process.env.REGISTER_RATE_LIMIT_MAX || 10),
  "REGISTER_RATE_LIMITED",
  emailAndIpKey,
);
const loginLimiter = createLimiter(
  Number(process.env.LOGIN_RATE_LIMIT_MAX || 5),
  "LOGIN_RATE_LIMITED",
  emailAndIpKey,
);
const passwordResetLimiter = createLimiter(
  Number(process.env.PASSWORD_RESET_RATE_LIMIT_MAX || 3),
  "PASSWORD_RESET_RATE_LIMITED",
  emailAndIpKey,
);
const refreshLimiter = createLimiter(
  Number(process.env.REFRESH_RATE_LIMIT_MAX || 30),
  "REFRESH_RATE_LIMITED",
);

module.exports = {
  loginLimiter,
  passwordResetLimiter,
  refreshLimiter,
  registerLimiter,
};
