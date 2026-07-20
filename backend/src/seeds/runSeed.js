require("dotenv").config({ quiet: true });
const { connectDatabase, disconnectDatabase } = require("../config/database");
const { seedDatabase } = require("./seedDatabase");

const run = async () => {
  await connectDatabase();
  await seedDatabase();
  await disconnectDatabase();
  console.log("YasGo seed completed.");
};

run().catch((error) => {
  console.error("YasGo seed failed:", error);
  process.exit(1);
});
