const fs = require("node:fs/promises");
const path = require("node:path");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const request = require("supertest");
const { app } = require("../src/app");
const { AuditLog } = require("../src/models/AuditLog");
const { DriverApplication } = require("../src/models/DriverApplication");
const { Review } = require("../src/models/Review");
const { User } = require("../src/models/User");
const { hashPassword } = require("../src/utils/password");
const { seedWilayas } = require("../src/seeds/seedDatabase");

let mongoServer;
let userToken;
let driverToken;
let adminToken;

const userInput = {
  fullName: "YasGo Sender",
  email: "sender@yasgo.test",
  phone: "+213555000001",
  password: "sender-password",
  accountType: "user",
};
const driverInput = {
  fullName: "YasGo Driver",
  email: "driver@yasgo.test",
  phone: "+213555000002",
  password: "driver-password",
  accountType: "driver",
};

const login = async (email, password) => {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
};

const upload = async (token, purpose, filename = "document.pdf", contentType = "application/pdf") => {
  const res = await request(app)
    .post("/api/v1/uploads")
    .set("Authorization", `Bearer ${token}`)
    .field("purpose", purpose)
    .attach("file", Buffer.from("yasgo-test-file"), { filename, contentType });
  expect(res.status).toBe(201);
  return res.body.data.file.id;
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  for (const modelName of mongoose.modelNames()) {
    await mongoose.model(modelName).deleteMany({});
  }
  await seedWilayas();
  await request(app).post("/api/v1/auth/register").send(userInput);
  await request(app).post("/api/v1/auth/register").send(driverInput);
  await User.create({
    fullName: "YasGo Admin",
    email: "admin@yasgo.test",
    phone: "+213555000003",
    passwordHash: await hashPassword("admin-password"),
    role: "admin",
  });
  userToken = await login(userInput.email, userInput.password);
  driverToken = await login(driverInput.email, driverInput.password);
  adminToken = await login("admin@yasgo.test", "admin-password");
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
  await fs.rm(path.resolve(process.cwd(), process.env.UPLOAD_DIR), { recursive: true, force: true });
});

it("supports the complete driver approval, negotiation, tracking, geofence, and review flow", async () => {
  const registrationFileId = await upload(driverToken, "vehicle_registration");
  const licenceFileId = await upload(driverToken, "driver_license");
  const criminalRecordFileId = await upload(driverToken, "criminal_record");

  const vehicleRes = await request(app)
    .post("/api/v1/vehicles")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      make: "Renault",
      model: "Master",
      year: 2021,
      registrationNumber: "00123-116-16",
      capacityKg: 1200,
      capacityVolumeM3: 10.5,
      carteGriseNumber: "CG-TEST-001",
      vehicleRegistrationFileId: registrationFileId,
    });
  expect(vehicleRes.status).toBe(201);
  const vehicleId = vehicleRes.body.data.vehicle.id;

  const applicationRes = await request(app)
    .post("/api/v1/driver-applications")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      licenceNumber: "DL-TEST-001",
      licenceIssuedAt: "2020-04-15",
      driverLicenseFileId: licenceFileId,
      casierJudiciaireNumber: "CJ-TEST-001",
      criminalRecordFileId,
    });
  expect(applicationRes.status).toBe(201);

  const approveRes = await request(app)
    .patch(`/api/v1/admin/driver-applications/${applicationRes.body.data.application.id}`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ status: "approved", decisionNote: "Documents verified." });
  expect(approveRes.status).toBe(200);
  expect(await AuditLog.countDocuments({ action: "DRIVER_APPROVED" })).toBe(1);
  expect(await DriverApplication.countDocuments({ status: "approved" })).toBe(1);

  const requestRes = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send({
      pickup: {
        wilayaCode: "16",
        address: "Alger Centre",
        location: { type: "Point", coordinates: [3.0588, 36.7538] },
      },
      destination: {
        wilayaCode: "31",
        address: "Oran Centre",
        location: { type: "Point", coordinates: [-0.6417, 35.6971] },
      },
      productDescription: "Five sealed boxes of clothing",
      category: "merchandise",
      weightKg: 200,
      dimensions: { lengthCm: 120, widthCm: 80, heightCm: 100 },
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
    });
  expect(requestRes.status).toBe(201);
  const requestId = requestRes.body.data.request._id;

  const tripRes = await request(app)
    .post("/api/v1/driver-trips")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      departure: {
        wilayaCode: "16",
        address: "Alger Centre",
        location: { type: "Point", coordinates: [3.0588, 36.7538] },
      },
      arrival: {
        wilayaCode: "31",
        address: "Oran Centre",
        location: { type: "Point", coordinates: [-0.6417, 35.6971] },
      },
      departureAt: new Date(Date.now() + 86400000).toISOString(),
      shift: "day",
    });
  expect(tripRes.status).toBe(201);
  const tripId = tripRes.body.data.trip._id;

  const estimateRes = await request(app)
    .post("/api/v1/price-estimates")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ requestId, tripId });
  expect(estimateRes.status).toBe(200);
  const amountDA = estimateRes.body.data.estimate.minimum;

  const offerRes = await request(app)
    .post(`/api/v1/delivery-requests/${requestId}/offers`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ tripId, amountDA });
  expect(offerRes.status).toBe(201);
  expect(offerRes.body.data.offer.driverTakeDA + offerRes.body.data.offer.yasgoTakeDA).toBe(amountDA);

  const counterRes = await request(app)
    .post(`/api/v1/offers/${offerRes.body.data.offer.id}/counteroffers`)
    .set("Authorization", `Bearer ${userToken}`)
    .send({ amountDA: estimateRes.body.data.estimate.maximum });
  expect(counterRes.status).toBe(201);

  const acceptRes = await request(app)
    .patch(`/api/v1/offers/${counterRes.body.data.offer.id}`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ status: "accepted" });
  expect(acceptRes.status).toBe(200);
  const deliveryId = acceptRes.body.data.delivery.id;

  for (const status of ["picked_up", "in_transit"]) {
    const statusRes = await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}`)
      .set("Authorization", `Bearer ${driverToken}`)
      .send({ status });
    expect(statusRes.status).toBe(200);
  }

  await request(app)
    .post(`/api/v1/deliveries/${deliveryId}/location-updates`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      location: { type: "Point", coordinates: [3.0588, 36.7538] },
      accuracyMeters: 20,
      recordedAt: new Date().toISOString(),
    })
    .expect(201);
  await request(app)
    .patch(`/api/v1/deliveries/${deliveryId}`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ status: "arrived" })
    .expect(409);

  await request(app)
    .post(`/api/v1/deliveries/${deliveryId}/location-updates`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      location: { type: "Point", coordinates: [-0.6417, 35.6971] },
      accuracyMeters: 20,
      recordedAt: new Date().toISOString(),
    })
    .expect(201);
  for (const status of ["arrived", "delivered"]) {
    await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}`)
      .set("Authorization", `Bearer ${driverToken}`)
      .send({ status })
      .expect(200);
  }

  await request(app)
    .post(`/api/v1/deliveries/${deliveryId}/reviews`)
    .set("Authorization", `Bearer ${userToken}`)
    .send({ rating: 5, comment: "Safe and on time." })
    .expect(201);
  expect(await Review.countDocuments()).toBe(1);

  const driver = await User.findOne({ email: driverInput.email });
  const profileRes = await request(app).get(`/api/v1/profiles/${driver.id}`);
  expect(profileRes.body.data.profile).toMatchObject({
    averageRating: 5,
    completedDeliveries: 1,
    isVerifiedDriver: true,
  });
});

it("seeds the complete 2026 wilaya catalogue", async () => {
  const res = await request(app).get("/api/v1/wilayas");
  expect(res.status).toBe(200);
  expect(res.body.data).toHaveLength(69);
  expect(res.body.data.at(-1).code).toBe("69");
});
