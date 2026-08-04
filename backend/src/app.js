require("dotenv").config({ quiet: true });
const cookieParser = require("cookie-parser");
const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const { adminRouter } = require("./routes/adminRoutes");
const { errorHandler } = require("./middleware/errorHandler");
const { notFound } = require("./middleware/notFound");
const { authRouter } = require("./routes/authRoutes");
const { deliveryRouter } = require("./routes/deliveryRoutes");
const { deliveryRequestRouter } = require("./routes/deliveryRequestRoutes");
const { driverApplicationRouter } = require("./routes/driverApplicationRoutes");
const { driverRouter } = require("./routes/driverRoutes");
const { driverTripRouter } = require("./routes/driverTripRoutes");
const { offerRouter } = require("./routes/offerRoutes");
const { pushRouter } = require("./routes/pushRoutes");
const { priceEstimateRouter } = require("./routes/priceEstimateRoutes");
const { profileRouter } = require("./routes/profileRoutes");
const { routingRouter } = require("./routes/routingRoutes");
const { uploadRouter } = require("./routes/uploadRoutes");
const { vehicleRouter } = require("./routes/vehicleRoutes");
const { wilayaRouter } = require("./routes/wilayaRoutes");
const { clientOriginMiddleware } = require("./config/clientOrigins");

const createApp = () => {
  const app = express();

  app.set("trust proxy", Number(process.env.TRUST_PROXY || 0));
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: clientOriginMiddleware,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.get("/api/v1/health", (_req, res) => {
    res.json({
      success: true,
      data: { status: "ok", timestamp: new Date().toISOString() },
    });
  });

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/profiles", profileRouter);
  app.use("/api/v1/uploads", uploadRouter);
  app.use("/api/v1/vehicles", vehicleRouter);
  app.use("/api/v1/driver-applications", driverApplicationRouter);
  app.use("/api/v1/drivers", driverRouter);
  app.use("/api/v1/wilayas", wilayaRouter);
  app.use("/api/v1/delivery-requests", deliveryRequestRouter);
  app.use("/api/v1/driver-trips", driverTripRouter);
  app.use("/api/v1/price-estimates", priceEstimateRouter);
  app.use("/api/v1/offers", offerRouter);
  app.use("/api/v1/push", pushRouter);
  app.use("/api/v1/routing", routingRouter);
  app.use("/api/v1/deliveries", deliveryRouter);
  app.use("/api/v1/admin", adminRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
};

const app = createApp();

module.exports = { app, createApp };
