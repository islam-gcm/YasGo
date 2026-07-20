const { Router } = require("express");
const {
  changePassword,
  forgotPassword,
  login,
  logout,
  me,
  refresh,
  register,
  resetPassword,
  updateMe,
} = require("../controllers/authController");
const { authenticate } = require("../middleware/authenticate");
const {
  loginLimiter,
  passwordResetLimiter,
  refreshLimiter,
  registerLimiter,
} = require("../middleware/rateLimiters");
const { validate } = require("../middleware/validate");
const {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateAccountSchema,
} = require("../validators/authValidators");

const router = Router();

router.post("/register", registerLimiter, validate(registerSchema), register);
router.post("/login", loginLimiter, validate(loginSchema), login);
router.post("/refresh", refreshLimiter, refresh);
router.post("/logout", logout);
router.get("/me", authenticate, me);
router.patch("/me", authenticate, validate(updateAccountSchema), updateMe);
router.patch(
  "/me/password",
  authenticate,
  passwordResetLimiter,
  validate(changePasswordSchema),
  changePassword,
);
router.post(
  "/forgot-password",
  passwordResetLimiter,
  validate(forgotPasswordSchema),
  forgotPassword,
);
router.post(
  "/reset-password",
  passwordResetLimiter,
  validate(resetPasswordSchema),
  resetPassword,
);

module.exports = { authRouter: router };
