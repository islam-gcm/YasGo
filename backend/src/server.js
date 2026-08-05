const http = require("node:http");
const { app } = require("./app");
const { connectDatabase, disconnectDatabase } = require("./config/database");
const { seedWilayas } = require("./seeds/seedDatabase");
const {
  normalizeLegacyDeliveryRequests,
} = require("./services/deliveryRequestMigrationService");
const { initializeSocket } = require("./socket");
const {
  getEmailTransportSummary,
  verifyEmailTransport,
} = require("./services/emailService");

let server;
const port = Number(process.env.PORT || 5000);

const start = async () => {
  await connectDatabase();
  await seedWilayas();
  await normalizeLegacyDeliveryRequests();
  server = http.createServer(app);
  initializeSocket(server);
  server.listen(port, () => {
    console.log(`YasGo API running on port ${port}`);
    verifyEmailTransport()
      .then(() =>
        console.log("YasGo email transport is ready.", getEmailTransportSummary()),
      )
      .catch((error) =>
        console.error("YasGo email transport is unavailable.", {
          transport: getEmailTransportSummary(),
          message: error.message,
          code: error.code,
          command: error.command,
          responseCode: error.responseCode,
        }),
      );
  });
};

const shutdown = async (signal) => {
  console.log(`${signal} received. Shutting down gracefully.`);

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await disconnectDatabase();
  process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

start().catch((error) => {
  console.error("Unable to start YasGo API:", error);
  process.exit(1);
});
