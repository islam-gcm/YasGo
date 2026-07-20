const { Wilaya } = require("../models/Wilaya");
const { User } = require("../models/User");
const { wilayas } = require("../data/wilayas");
const { hashPassword } = require("../utils/password");

const seedWilayas = async () => {
  await Promise.all(
    wilayas.map((wilaya) =>
      Wilaya.updateOne({ code: wilaya.code }, { $set: wilaya }, { upsert: true }),
    ),
  );
};

const seedAdmin = async () => {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_PHONE) return;

  await User.updateOne(
    { email: process.env.ADMIN_EMAIL.trim().toLowerCase() },
    {
      $setOnInsert: {
        fullName: process.env.ADMIN_NAME || "YasGo Admin",
        email: process.env.ADMIN_EMAIL.trim().toLowerCase(),
        phone: process.env.ADMIN_PHONE,
        passwordHash: await hashPassword(process.env.ADMIN_PASSWORD),
        role: "admin",
        status: "active",
      },
    },
    { upsert: true },
  );
};

const seedDatabase = async () => {
  await seedWilayas();
  await seedAdmin();
};

module.exports = { seedAdmin, seedDatabase, seedWilayas };
