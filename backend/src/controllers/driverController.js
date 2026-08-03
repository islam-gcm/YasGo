const { serializeUser } = require("../utils/serializeUser");

const updateAvailability = async (req, res) => {
  const { isOnline, location } = req.validated.body;

  if (req.user.isOnline !== isOnline) {
    req.user.isOnline = isOnline;
    req.user.availabilityChangedAt = new Date();
    await req.user.save();
  }
  if (isOnline && location) {
    req.user.lastKnownLocation = location;
    req.user.lastLocationAt = new Date();
    await req.user.save();
  } else if (!isOnline && (req.user.lastKnownLocation || req.user.lastLocationAt)) {
    req.user.lastKnownLocation = undefined;
    req.user.lastLocationAt = undefined;
    await req.user.save();
  }

  res.json({
    success: true,
    data: { account: serializeUser(req.user, "approved") },
  });
};

module.exports = { updateAvailability };
