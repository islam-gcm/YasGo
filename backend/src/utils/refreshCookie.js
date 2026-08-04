const refreshCookieName = process.env.REFRESH_COOKIE_NAME || "yasgo_refresh";

const allowedSameSiteValues = new Set(["lax", "strict", "none"]);

const refreshCookieSameSite = () => {
  const configured = process.env.REFRESH_COOKIE_SAME_SITE?.toLowerCase();
  return allowedSameSiteValues.has(configured) ? configured : "lax";
};

const baseOptions = () => {
  const sameSite = refreshCookieSameSite();
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || sameSite === "none",
    sameSite,
    path: "/api/v1/auth",
  };
};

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
