const fs = require("node:fs/promises");
const path = require("node:path");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const request = require("supertest");
const { app } = require("../src/app");
const { AuditLog } = require("../src/models/AuditLog");
const { DriverApplication } = require("../src/models/DriverApplication");
const { Review } = require("../src/models/Review");
const { DeliveryRequest } = require("../src/models/DeliveryRequest");
const { User } = require("../src/models/User");
const { hashPassword } = require("../src/utils/password");
const { setIo } = require("../src/utils/realtime");
const { seedWilayas } = require("../src/seeds/seedDatabase");
const {
  normalizeLegacyDeliveryRequests,
} = require("../src/services/deliveryRequestMigrationService");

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
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
};

const upload = async (
  token,
  purpose,
  filename = "document.pdf",
  contentType = "application/pdf",
) => {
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
  await fs.rm(path.resolve(process.cwd(), process.env.UPLOAD_DIR), {
    recursive: true,
    force: true,
  });
});

it("keeps unapproved drivers and non-driver accounts offline", async () => {
  const unapprovedResponse = await request(app)
    .patch("/api/v1/drivers/me/availability")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ isOnline: true });
  expect(unapprovedResponse.status).toBe(403);
  expect(unapprovedResponse.body.error.code).toBe("DRIVER_NOT_APPROVED");

  const senderResponse = await request(app)
    .patch("/api/v1/drivers/me/availability")
    .set("Authorization", `Bearer ${userToken}`)
    .send({ isOnline: true });
  expect(senderResponse.status).toBe(403);
  expect(senderResponse.body.error.code).toBe("DRIVER_REQUIRED");
});

it("serves uploaded avatars to a separately hosted web client", async () => {
  const avatarId = await upload(userToken, "avatar", "avatar.png", "image/png");
  const response = await request(app).get(`/api/v1/uploads/${avatarId}`);

  expect(response.status).toBe(200);
  expect(response.headers["content-type"]).toContain("image/png");
  expect(response.headers["cross-origin-resource-policy"]).toBe("cross-origin");
});

it("accepts the current pickup minute and rejects earlier pickup times", async () => {
  const payload = (preferredDate) => ({
    pickup: {
      wilayaCode: "16",
      address: "Grande Poste",
      location: { type: "Point", coordinates: [3.0588, 36.7538] },
    },
    destination: {
      wilayaCode: "31",
      address: "Port of Oran",
      location: { type: "Point", coordinates: [-0.6417, 35.6971] },
    },
    productDescription: "Six sealed cartons",
    category: "merchandise",
    weightKg: 120,
    dimensions: { lengthCm: 80, widthCm: 60, heightCm: 50 },
    requiresRefrigeration: false,
    preferredDate,
  });
  const currentMinute = new Date();
  currentMinute.setSeconds(0, 0);

  const current = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send({ ...payload(currentMinute.toISOString()), publicationMode: "now" });
  expect(current.status).toBe(201);
  expect(current.body.data.request).toMatchObject({
    publicationMode: "now",
    matchingStatus: "open",
  });
  expect(
    new Date(current.body.data.request.matchingExpiresAt).getTime(),
  ).toBeGreaterThan(Date.now() + 29 * 60 * 1000);

  const earlierMinute = new Date(currentMinute.getTime() - 60_000);
  const past = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send(payload(earlierMinute.toISOString()));
  expect(past.status).toBe(422);
  expect(past.body.error.details).toContainEqual({
    field: "preferredDate",
    message: "Pickup time cannot be in the past.",
  });
});

it("publishes scheduled requests immediately and closes immediate matching after 30 minutes", async () => {
  const future = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const scheduled = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send({
      pickup: {
        wilayaCode: "16",
        address: "Bab Ezzouar",
        location: { type: "Point", coordinates: [3.1829, 36.7167] },
      },
      destination: {
        wilayaCode: "31",
        address: "Oran Station",
        location: { type: "Point", coordinates: [-0.6308, 35.6911] },
      },
      productDescription: "Scheduled load visible in advance",
      category: "merchandise",
      weightKg: 20,
      dimensions: { lengthCm: 30, widthCm: 30, heightCm: 30 },
      requiresRefrigeration: false,
      publicationMode: "scheduled",
      preferredDate: future,
    });
  expect(scheduled.status).toBe(201);
  expect(scheduled.body.data.request).toMatchObject({
    publicationMode: "scheduled",
    matchingStatus: "open",
  });
  expect(scheduled.body.data.request.publishedAt).toBeTruthy();
  expect(scheduled.body.data.request.matchingExpiresAt).toBeUndefined();

  const immediate = await request(app)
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
      productDescription: "Immediate load that will time out",
      category: "merchandise",
      weightKg: 20,
      dimensions: { lengthCm: 30, widthCm: 30, heightCm: 30 },
      requiresRefrigeration: false,
      publicationMode: "now",
      preferredDate: new Date().toISOString(),
    });
  expect(immediate.status).toBe(201);
  await DeliveryRequest.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(immediate.body.data.request._id) },
    {
      $unset: {
        publicationMode: "",
        publishedAt: "",
        matchingExpiresAt: "",
        matchingStatus: "",
      },
    },
  );
  expect(await normalizeLegacyDeliveryRequests()).toBe(1);
  const normalizedImmediate = await DeliveryRequest.findById(
    immediate.body.data.request._id,
  ).lean();
  expect(normalizedImmediate).toMatchObject({
    publicationMode: "now",
    matchingStatus: "open",
  });
  expect(normalizedImmediate.matchingExpiresAt).toBeInstanceOf(Date);
  await DeliveryRequest.updateOne(
    { _id: immediate.body.data.request._id },
    { $set: { matchingExpiresAt: new Date(Date.now() - 1) } },
  );
  const listed = await request(app)
    .get("/api/v1/delivery-requests/me")
    .set("Authorization", `Bearer ${userToken}`);
  expect(listed.status).toBe(200);
  expect(
    listed.body.data.items.find(
      (item) => item._id === immediate.body.data.request._id,
    ),
  ).toMatchObject({ matchingStatus: "no_drivers" });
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
      year: new Date().getFullYear() + 1,
      registrationNumber: "00123-116-16",
      capacityKg: 1200,
      capacityVolumeM3: 10.5,
      hasRefrigeration: false,
      carteGriseNumber: "CG-TEST-001",
      vehicleRegistrationFileId: registrationFileId,
    });
  expect(vehicleRes.status).toBe(201);
  expect(vehicleRes.body.data.vehicle.hasRefrigeration).toBe(false);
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

  const changesRequestedRes = await request(app)
    .patch(
      `/api/v1/admin/driver-applications/${applicationRes.body.data.application.id}`,
    )
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      status: "changes_requested",
      decisionNote:
        "The driver licence image is blurred. Upload a clearer copy.",
      requestedDocuments: ["driver_license"],
    });
  expect(changesRequestedRes.status).toBe(200);
  expect(changesRequestedRes.body.data.application).toMatchObject({
    status: "changes_requested",
    requestedDocuments: ["driver_license"],
  });
  expect(
    await AuditLog.countDocuments({ action: "DRIVER_CHANGES_REQUESTED" }),
  ).toBe(1);

  const clearerLicenceFileId = await upload(
    driverToken,
    "driver_license",
    "clear-driver-licence.pdf",
  );
  const resubmitApplicationRes = await request(app)
    .patch("/api/v1/driver-applications/me")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      licenceNumber: "DL-TEST-001",
      licenceIssuedAt: "2020-04-15",
      driverLicenseFileId: clearerLicenceFileId,
      casierJudiciaireNumber: "CJ-TEST-001",
      criminalRecordFileId,
    });
  expect(resubmitApplicationRes.status).toBe(200);
  expect(resubmitApplicationRes.body.data.application).toMatchObject({
    status: "pending",
    requestedDocuments: [],
  });

  const realtimeEvents = [];
  setIo({
    to: (room) => ({
      emit: (event, payload) => realtimeEvents.push({ room, event, payload }),
    }),
  });
  const approveRes = await request(app)
    .patch(
      `/api/v1/admin/driver-applications/${applicationRes.body.data.application.id}`,
    )
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ status: "approved", decisionNote: "Documents verified." });
  expect(approveRes.status).toBe(200);
  expect(realtimeEvents).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        room: expect.stringMatching(/^account:/),
        event: "driver.approved",
        payload: expect.objectContaining({
          type: "driver.approved",
          title: "Welcome to YasGo",
        }),
      }),
    ]),
  );
  setIo(undefined);
  expect(await AuditLog.countDocuments({ action: "DRIVER_APPROVED" })).toBe(1);
  expect(await DriverApplication.countDocuments({ status: "approved" })).toBe(
    1,
  );

  const onlineResponse = await request(app)
    .patch("/api/v1/drivers/me/availability")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      isOnline: true,
      location: { type: "Point", coordinates: [2.9, 36.7538] },
    });
  expect(onlineResponse.status).toBe(200);
  expect(onlineResponse.body.data.account).toMatchObject({
    role: "driver",
    driverApprovalStatus: "approved",
    isOnline: true,
  });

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
      requiresRefrigeration: true,
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
    });
  expect(requestRes.status).toBe(201);
  expect(requestRes.body.data.request.requiresRefrigeration).toBe(true);
  const requestId = requestRes.body.data.request._id;

  const otherAreaRequestRes = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send({
      pickup: {
        wilayaCode: "31",
        address: "Oran Port",
        location: { type: "Point", coordinates: [-0.6417, 35.6971] },
      },
      destination: {
        wilayaCode: "31",
        address: "Oran Centre",
        location: { type: "Point", coordinates: [-0.62, 35.7] },
      },
      productDescription: "Refrigerated load outside the starting area",
      category: "merchandise",
      weightKg: 100,
      dimensions: { lengthCm: 80, widthCm: 60, heightCm: 50 },
      requiresRefrigeration: true,
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
    });
  expect(otherAreaRequestRes.status).toBe(201);

  const departureMinute = new Date();
  departureMinute.setSeconds(0, 0);
  const tripRes = await request(app)
    .post("/api/v1/driver-trips")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      departure: { wilayaCode: "16" },
      arrival: { wilayaCode: "31" },
      departureAt: departureMinute.toISOString(),
      shift: "day",
    });
  expect(tripRes.status).toBe(201);
  expect(tripRes.body.data.trip.departure).toMatchObject({
    address: "Alger",
    location: { type: "Point", coordinates: [3.0588, 36.7538] },
  });
  expect(tripRes.body.data.trip.arrival).toMatchObject({
    address: "Oran",
    location: { type: "Point", coordinates: [-0.6417, 35.6971] },
  });
  const tripId = tripRes.body.data.trip._id;

  const pastMinute = new Date(departureMinute.getTime() - 60000);
  const pastTripRes = await request(app)
    .post("/api/v1/driver-trips")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      departure: { wilayaCode: "16" },
      departureAt: pastMinute.toISOString(),
      shift: "day",
    });
  expect(pastTripRes.status).toBe(422);
  expect(pastTripRes.body.error.details).toContainEqual({
    field: "departureAt",
    message: "Departure time cannot be in the past.",
  });

  const legacyTripRes = await request(app)
    .post("/api/v1/driver-trips")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      departure: {
        wilayaCode: "16",
        address: "Untrusted old client address",
        location: { type: "Point", coordinates: [0, 0] },
      },
      departureAt: new Date(Date.now() + 7200000).toISOString(),
      shift: "day",
    });
  expect(legacyTripRes.status).toBe(201);
  expect(legacyTripRes.body.data.trip.departure).toMatchObject({
    address: "Alger",
    location: { type: "Point", coordinates: [3.0588, 36.7538] },
  });

  const publishedNowRequestRes = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send({
      pickup: {
        wilayaCode: "16",
        address: "Hydra",
        location: { type: "Point", coordinates: [3.0415, 36.741] },
      },
      destination: {
        wilayaCode: "31",
        address: "Oran Centre",
        location: { type: "Point", coordinates: [-0.6417, 35.6971] },
      },
      productDescription: "Public-now load for an upcoming matching trip",
      category: "merchandise",
      weightKg: 80,
      dimensions: { lengthCm: 60, widthCm: 40, heightCm: 40 },
      requiresRefrigeration: false,
      publicationMode: "now",
      preferredDate: new Date().toISOString(),
    });
  expect(publishedNowRequestRes.status).toBe(201);

  const publishedNowMatches = await request(app)
    .get(`/api/v1/driver-trips/${legacyTripRes.body.data.trip._id}/matches`)
    .set("Authorization", `Bearer ${driverToken}`);
  expect(publishedNowMatches.status).toBe(200);
  expect(publishedNowMatches.body.data.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        requestId: publishedNowRequestRes.body.data.request._id,
      }),
    ]),
  );
  const cancelPublishedNow = await request(app)
    .delete(
      `/api/v1/delivery-requests/${publishedNowRequestRes.body.data.request._id}`,
    )
    .set("Authorization", `Bearer ${userToken}`);
  expect(cancelPublishedNow.status).toBe(204);

  const incompatibleMatches = await request(app)
    .get(`/api/v1/driver-trips/${tripId}/matches`)
    .set("Authorization", `Bearer ${driverToken}`);
  expect(incompatibleMatches.status).toBe(200);
  expect(incompatibleMatches.body.data.items).toHaveLength(0);

  const incompatibleEstimate = await request(app)
    .post("/api/v1/price-estimates")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ requestId, tripId });
  expect(incompatibleEstimate.status).toBe(409);
  expect(incompatibleEstimate.body.error.code).toBe(
    "REFRIGERATED_VEHICLE_REQUIRED",
  );

  const refrigeratedVehicleRes = await request(app)
    .patch(`/api/v1/vehicles/${vehicleId}`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ hasRefrigeration: true });
  expect(refrigeratedVehicleRes.status).toBe(200);
  expect(refrigeratedVehicleRes.body.data.vehicle.hasRefrigeration).toBe(true);

  const compatibleMatches = await request(app)
    .get(`/api/v1/driver-trips/${tripId}/matches`)
    .set("Authorization", `Bearer ${driverToken}`);
  expect(compatibleMatches.status).toBe(200);
  expect(compatibleMatches.body.data.items).toHaveLength(1);
  expect(compatibleMatches.body.data.items[0]).toMatchObject({
    pickupWilaya: "Alger",
    pickupLandmark: "Alger Centre",
    destinationWilaya: "Oran",
    destinationLandmark: "Oran Centre",
    requiresRefrigeration: true,
    distanceBasis: "live",
  });

  const readySoonRequestRes = await request(app)
    .post("/api/v1/delivery-requests")
    .set("Authorization", `Bearer ${userToken}`)
    .send({
      pickup: {
        wilayaCode: "16",
        address: "Bab Ezzouar",
        location: { type: "Point", coordinates: [3.1829, 36.7167] },
      },
      destination: {
        wilayaCode: "31",
        address: "Oran Station",
        location: { type: "Point", coordinates: [-0.6308, 35.6911] },
      },
      productDescription: "Load ready shortly before the driver leaves",
      category: "merchandise",
      weightKg: 90,
      dimensions: { lengthCm: 60, widthCm: 40, heightCm: 40 },
      requiresRefrigeration: false,
      preferredDate: new Date(Date.now() + 5 * 60000).toISOString(),
    });
  expect(readySoonRequestRes.status).toBe(201);

  const graceTripRes = await request(app)
    .post("/api/v1/driver-trips")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      departure: { wilayaCode: "16" },
      arrival: { wilayaCode: "31" },
      departureAt: new Date(Date.now() + 35 * 60000).toISOString(),
      shift: "day",
    });
  expect(graceTripRes.status).toBe(201);

  const graceMatches = await request(app)
    .get(`/api/v1/driver-trips/${graceTripRes.body.data.trip._id}/matches`)
    .set("Authorization", `Bearer ${driverToken}`);
  expect(graceMatches.status).toBe(200);
  expect(graceMatches.body.data.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        requestId: readySoonRequestRes.body.data.request._id,
      }),
    ]),
  );
  const tooEarlyRequestRes = await request(app)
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
      productDescription: "Scheduled before the trip departure",
      category: "merchandise",
      weightKg: 100,
      dimensions: { lengthCm: 80, widthCm: 60, heightCm: 50 },
      requiresRefrigeration: false,
      preferredDate: new Date(Date.now() + 30 * 60000).toISOString(),
    });
  expect(tooEarlyRequestRes.status).toBe(201);

  const openDestinationTripRes = await request(app)
    .post("/api/v1/driver-trips")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({
      vehicleId,
      departure: { wilayaCode: "16" },
      departureAt: new Date(Date.now() + 43200000).toISOString(),
      shift: "day",
    });
  expect(openDestinationTripRes.status).toBe(201);
  expect(openDestinationTripRes.body.data.trip.arrival).toBeUndefined();

  const openDestinationMatches = await request(app)
    .get(
      `/api/v1/driver-trips/${openDestinationTripRes.body.data.trip._id}/matches`,
    )
    .set("Authorization", `Bearer ${driverToken}`);
  expect(openDestinationMatches.status).toBe(200);
  expect(openDestinationMatches.body.data.items).toHaveLength(1);
  expect(openDestinationMatches.body.data.items[0].destinationWilaya).toBe(
    "Oran",
  );

  const offlineResponse = await request(app)
    .patch("/api/v1/drivers/me/availability")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ isOnline: false });
  expect(offlineResponse.status).toBe(200);
  expect(offlineResponse.body.data.account.isOnline).toBe(false);

  const offlineMatches = await request(app)
    .get(
      `/api/v1/driver-trips/${openDestinationTripRes.body.data.trip._id}/matches`,
    )
    .set("Authorization", `Bearer ${driverToken}`);
  expect(offlineMatches.status).toBe(409);
  expect(offlineMatches.body.error.code).toBe("DRIVER_OFFLINE");

  await request(app)
    .patch("/api/v1/drivers/me/availability")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ isOnline: true });

  const estimateRes = await request(app)
    .post("/api/v1/price-estimates")
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ requestId, tripId });
  expect(estimateRes.status).toBe(200);
  expect(estimateRes.body.data.estimate.factors).toMatchObject({
    requiresRefrigeration: true,
    vehicleHasRefrigeration: true,
    refrigerationFactor: 1.15,
  });
  const amountDA = estimateRes.body.data.estimate.minimum;

  const offerRes = await request(app)
    .post(`/api/v1/delivery-requests/${requestId}/offers`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ tripId, amountDA });
  expect(offerRes.status).toBe(201);
  expect(
    offerRes.body.data.offer.driverTakeDA +
      offerRes.body.data.offer.yasgoTakeDA,
  ).toBe(amountDA);

  const customerOffersRes = await request(app)
    .get("/api/v1/offers/me")
    .set("Authorization", `Bearer ${userToken}`);
  expect(customerOffersRes.status).toBe(200);
  expect(customerOffersRes.body.data.items[0]).not.toHaveProperty(
    "driverTakeDA",
  );
  expect(customerOffersRes.body.data.items[0]).not.toHaveProperty(
    "yasgoTakeDA",
  );
  expect(customerOffersRes.body.data.items[0]).toMatchObject({
    requestId,
    tripId,
    driverId: expect.any(String),
    senderId: expect.any(String),
    createdById: expect.any(String),
  });

  const customerPriceRangeRes = await request(app)
    .get(`/api/v1/offers/${offerRes.body.data.offer.id}/price-range`)
    .set("Authorization", `Bearer ${userToken}`);
  expect(customerPriceRangeRes.status).toBe(200);
  expect(customerPriceRangeRes.body.data.priceRange).toMatchObject({
    currency: "DA",
    minimum: estimateRes.body.data.estimate.minimum,
    maximum: estimateRes.body.data.estimate.maximum,
  });
  expect(customerPriceRangeRes.body.data.priceRange).not.toHaveProperty(
    "driverTakeDA",
  );

  const counterRes = await request(app)
    .post(`/api/v1/offers/${offerRes.body.data.offer.id}/counteroffers`)
    .set("Authorization", `Bearer ${userToken}`)
    .send({ amountDA: estimateRes.body.data.estimate.maximum });
  expect(counterRes.status).toBe(201);
  expect(counterRes.body.data.offer).not.toHaveProperty("driverTakeDA");
  expect(counterRes.body.data.offer).not.toHaveProperty("yasgoTakeDA");

  const driverOffersRes = await request(app)
    .get("/api/v1/offers/me")
    .set("Authorization", `Bearer ${driverToken}`);
  expect(driverOffersRes.status).toBe(200);
  expect(driverOffersRes.body.data.items[0]).toHaveProperty("driverTakeDA");
  expect(driverOffersRes.body.data.items[0]).toHaveProperty("yasgoTakeDA");

  const acceptRes = await request(app)
    .patch(`/api/v1/offers/${counterRes.body.data.offer.id}`)
    .set("Authorization", `Bearer ${driverToken}`)
    .send({ status: "accepted" });
  expect(acceptRes.status).toBe(200);
  const deliveryId = acceptRes.body.data.delivery.id;

  const [acceptedForCustomer, acceptedForDriver] = await Promise.all([
    request(app)
      .get("/api/v1/offers/me")
      .set("Authorization", `Bearer ${userToken}`),
    request(app)
      .get("/api/v1/offers/me")
      .set("Authorization", `Bearer ${driverToken}`),
  ]);
  expect(
    acceptedForCustomer.body.data.items.find(
      (item) => item.id === counterRes.body.data.offer.id,
    ),
  ).toMatchObject({ status: "accepted" });
  expect(
    acceptedForDriver.body.data.items.find(
      (item) => item.id === counterRes.body.data.offer.id,
    ),
  ).toMatchObject({ status: "accepted" });
  const counterAcceptedRes = await request(app)
    .post(`/api/v1/offers/${counterRes.body.data.offer.id}/counteroffers`)
    .set("Authorization", `Bearer ${userToken}`)
    .send({ amountDA: estimateRes.body.data.estimate.minimum });
  expect(counterAcceptedRes.status).toBe(409);
  expect(counterAcceptedRes.body.error.code).toBe("OFFER_NOT_ACTIONABLE");

  const customerDeliveryRes = await request(app)
    .get(`/api/v1/deliveries/${deliveryId}`)
    .set("Authorization", `Bearer ${userToken}`);
  expect(customerDeliveryRes.status).toBe(200);
  expect(
    customerDeliveryRes.body.data.delivery.acceptedOffer,
  ).not.toHaveProperty("driverTakeDA");
  expect(
    customerDeliveryRes.body.data.delivery.acceptedOffer,
  ).not.toHaveProperty("yasgoTakeDA");

  const driverDeliveryRes = await request(app)
    .get(`/api/v1/deliveries/${deliveryId}`)
    .set("Authorization", `Bearer ${driverToken}`);
  expect(driverDeliveryRes.status).toBe(200);
  expect(driverDeliveryRes.body.data.delivery.acceptedOffer).toHaveProperty(
    "driverTakeDA",
  );
  expect(driverDeliveryRes.body.data.delivery.acceptedOffer).toHaveProperty(
    "yasgoTakeDA",
  );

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
