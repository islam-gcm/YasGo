const {
  changeCurrentPassword,
  getCurrentAccount,
  loginAccount,
  registerAccount,
  requestPasswordReset,
  resetForgottenPassword,
  updateCurrentAccount,
} = require("../services/authService");
const {
  revokeRefreshSession,
  rotateRefreshSession,
} = require("../services/refreshSessionService");
const { ApiError } = require("../utils/ApiError");
const {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} = require("../utils/refreshCookie");

const requestContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? "unknown",
});

const register = async (req, res) => {
  const account = await registerAccount(req.validated.body);
  res.status(201).json({ success: true, data: { account } });
};

const login = async (req, res) => {
  const result = await loginAccount(req.validated.body, requestContext(req));
  setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);

  res.status(200).json({
    success: true,
    data: {
      accessToken: result.accessToken,
      account: result.account,
    },
  });
};

const refresh = async (req, res) => {
  const currentRefreshToken = readRefreshCookie(req);
  if (!currentRefreshToken) {
    throw new ApiError(401, "REFRESH_TOKEN_REQUIRED", "A refresh session is required.");
  }

  try {
    const result = await rotateRefreshSession(currentRefreshToken, requestContext(req));
    setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
    res.status(200).json({
      success: true,
      data: { accessToken: result.accessToken },
    });
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }
};

const logout = async (req, res) => {
  const refreshToken = readRefreshCookie(req);
  if (refreshToken) {
    await revokeRefreshSession(refreshToken);
  }
  clearRefreshCookie(res);
  res.status(204).send();
};

const me = async (req, res) => {
  res.status(200).json({
    success: true,
    data: { account: await getCurrentAccount(req.user) },
  });
};

const updateMe = async (req, res) => {
  const account = await updateCurrentAccount(req.user, req.validated.body);
  res.status(200).json({ success: true, data: { account } });
};

const changePassword = async (req, res) => {
  await changeCurrentPassword(req.user.id, req.validated.body);
  clearRefreshCookie(res);
  res.status(204).send();
};

const forgotPassword = async (req, res) => {
  await requestPasswordReset(req.validated.body.email);
  res.status(202).json({
    success: true,
    message: "If the account exists, password-reset instructions will be sent.",
  });
};

const resetPassword = async (req, res) => {
  await resetForgottenPassword(req.validated.body);
  clearRefreshCookie(res);
  res.status(204).send();
};

module.exports = {
  changePassword,
  forgotPassword,
  login,
  logout,
  me,
  refresh,
  register,
  resetPassword,
  updateMe,
};
