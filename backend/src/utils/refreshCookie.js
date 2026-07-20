const refreshCookieName = process.env.REFRESH_COOKIE_NAME || "yasgo_refresh";

const baseOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/v1/auth",
});

const setRefreshCookie = (res, token, expiresAt) => {
  res.cookie(refreshCookieName, token, {
    ...baseOptions(),
    expires: expiresAt,
  });
};

const clearRefreshCookie = (res) => {
  res.clearCookie(refreshCookieName, baseOptions());
};

const readRefreshCookie = (req) => req.cookies?.[refreshCookieName];

module.exports = { clearRefreshCookie, readRefreshCookie, setRefreshCookie };
