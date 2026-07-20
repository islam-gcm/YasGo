const mongoose = require("mongoose");

const connectDatabase = async (
  uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/yasgo",
) => {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
};

const disconnectDatabase = async () => {
  await mongoose.disconnect();
};

module.exports = { connectDatabase, disconnectDatabase };
