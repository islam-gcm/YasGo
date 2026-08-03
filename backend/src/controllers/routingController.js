const { getDrivingRoute: resolveDrivingRoute } = require("../services/routingService");

const getDrivingRoute = async (req, res) => {
  const route = await resolveDrivingRoute(req.validated.query);
  res.json({ success: true, data: { route } });
};

module.exports = { getDrivingRoute };
