const { AuditLog } = require("../models/AuditLog");
const { Delivery } = require("../models/Delivery");
const { DriverApplication } = require("../models/DriverApplication");
const { User } = require("../models/User");
const { ApiError } = require("../utils/ApiError");
const { getPagination, paginated } = require("../utils/pagination");
const { serializeUser } = require("../utils/serializeUser");
const { revokeAllUserSessions } = require("../services/refreshSessionService");
const { findWilaya } = require("../services/resourceService");
const { writeAudit } = require("../services/auditService");
const { sendPushToUser } = require("../services/pushService");
const { emitToAccount } = require("../utils/realtime");
const { serializeApplication } = require("./driverApplicationController");

const listDriverApplications = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.submittedFrom || req.query.submittedTo) {
    filter.createdAt = {};
    if (req.query.submittedFrom)
      filter.createdAt.$gte = new Date(req.query.submittedFrom);
    if (req.query.submittedTo)
      filter.createdAt.$lte = new Date(req.query.submittedTo);
  }
  if (req.query.search) {
    const users = await User.find({
      $or: [
        {
          fullName: new RegExp(
            req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            "i",
          ),
        },
        {
          email: new RegExp(
            req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            "i",
          ),
        },
      ],
    }).distinct("_id");
    filter.driver = { $in: users };
  }
  const [applications, total] = await Promise.all([
    DriverApplication.find(filter)
      .populate("driver", "fullName email phone status")
      .populate("vehicle", "make model year registrationNumber capacityKg")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    DriverApplication.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: paginated(applications, total, page, limit),
  });
};

const getDriverApplication = async (req, res) => {
  const application = await DriverApplication.findById(req.params.applicationId)
    .populate("driver", "fullName email phone status")
    .populate("vehicle", "+carteGriseNumber +registrationFile")
    .populate("reviewedBy", "fullName email");
  if (!application)
    throw new ApiError(
      404,
      "APPLICATION_NOT_FOUND",
      "The application was not found.",
    );
  res.json({
    success: true,
    data: {
      application: {
        ...serializeApplication(application),
        driver: application.driver,
        vehicle: application.vehicle
          ? {
              id: application.vehicle.id,
              make: application.vehicle.make,
              model: application.vehicle.model,
              year: application.vehicle.year,
              registrationNumber: application.vehicle.registrationNumber,
              capacityKg: application.vehicle.capacityKg,
              carteGriseNumber: application.vehicle.carteGriseNumber,
              vehicleRegistrationFileId: application.vehicle.registrationFile,
            }
          : null,
      },
    },
  });
};

const reviewDriverApplication = async (req, res) => {
  const application = await DriverApplication.findById(
    req.params.applicationId,
  );
  if (!application)
    throw new ApiError(
      404,
      "APPLICATION_NOT_FOUND",
      "The application was not found.",
    );
  if (application.status !== "pending") {
    throw new ApiError(
      409,
      "APPLICATION_NOT_PENDING",
      "Only a pending application can be reviewed.",
    );
  }
  const previousStatus = application.status;
  application.status = req.validated.body.status;
  application.decisionNote = req.validated.body.decisionNote;
  application.requestedDocuments =
    application.status === "changes_requested"
      ? req.validated.body.requestedDocuments
      : [];
  application.reviewedBy = req.user.id;
  application.reviewedAt = new Date();
  await application.save();
  await writeAudit(req, {
    action:
      application.status === "approved"
        ? "DRIVER_APPROVED"
        : application.status === "changes_requested"
          ? "DRIVER_CHANGES_REQUESTED"
          : "DRIVER_REJECTED",
    targetModel: "DriverApplication",
    targetId: application.id,
    changes: {
      status: { from: previousStatus, to: application.status },
      decisionNote: application.decisionNote,
      requestedDocuments: application.requestedDocuments,
    },
  });
  if (application.status === "approved") {
    const notification = {
      type: "driver.approved",
      title: "Welcome to YasGo",
      body: "Your driver account is approved. You can now go online, publish trips and receive delivery requests.",
    };
    emitToAccount(application.driver, "driver.approved", notification);
    await sendPushToUser(application.driver, notification);
  }
  res.json({
    success: true,
    data: { application: serializeApplication(application) },
  });
};

const listAccounts = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { fullName: new RegExp(escaped, "i") },
      { email: new RegExp(escaped, "i") },
    ];
  }
  const [accounts, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: paginated(
      accounts.map((account) => serializeUser(account)),
      total,
      page,
      limit,
    ),
  });
};

const updateAccountStatus = async (req, res) => {
  if (req.params.accountId === req.user.id) {
    throw new ApiError(
      409,
      "ADMIN_SELF_STATUS_FORBIDDEN",
      "An admin cannot change their own status.",
    );
  }
  const account = await User.findById(req.params.accountId);
  if (!account)
    throw new ApiError(404, "ACCOUNT_NOT_FOUND", "The account was not found.");
  const previousStatus = account.status;
  account.status = req.validated.body.status;
  if (account.role === "driver" && account.status !== "active") {
    account.isOnline = false;
    account.availabilityChangedAt = new Date();
  }
  account.authVersion += 1;
  await account.save();
  await revokeAllUserSessions(account.id, "account_unavailable");
  await writeAudit(req, {
    action: "ACCOUNT_STATUS_CHANGED",
    targetModel: "User",
    targetId: account.id,
    changes: {
      status: { from: previousStatus, to: account.status },
      reason: req.validated.body.reason,
    },
  });
  res.json({ success: true, data: { account: serializeUser(account) } });
};

const listAdminDeliveries = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.driverId) filter.driver = req.query.driverId;
  if (req.query.senderId) filter.sender = req.query.senderId;
  if (req.query.fromDate || req.query.toDate) {
    filter.createdAt = {};
    if (req.query.fromDate)
      filter.createdAt.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) filter.createdAt.$lte = new Date(req.query.toDate);
  }
  if (req.query.pickupWilayaCode || req.query.destinationWilayaCode) {
    const requestFilter = {};
    if (req.query.pickupWilayaCode)
      requestFilter["pickup.wilaya"] = (
        await findWilaya(req.query.pickupWilayaCode)
      ).id;
    if (req.query.destinationWilayaCode) {
      requestFilter["destination.wilaya"] = (
        await findWilaya(req.query.destinationWilayaCode)
      ).id;
    }
    const { DeliveryRequest } = require("../models/DeliveryRequest");
    filter.request = {
      $in: await DeliveryRequest.find(requestFilter).distinct("_id"),
    };
  }
  const [items, total] = await Promise.all([
    Delivery.find(filter)
      .populate("sender", "fullName email phone")
      .populate("driver", "fullName email phone")
      .populate("request")
      .populate("acceptedOffer", "amountDA driverTakeDA yasgoTakeDA")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Delivery.countDocuments(filter),
  ]);
  res.json({ success: true, data: paginated(items, total, page, limit) });
};

const listAuditLogs = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  for (const [queryKey, field] of [
    ["actorId", "actor"],
    ["action", "action"],
    ["targetModel", "targetModel"],
    ["targetId", "targetId"],
  ])
    if (req.query[queryKey]) filter[field] = req.query[queryKey];
  if (req.query.fromDate || req.query.toDate) {
    filter.createdAt = {};
    if (req.query.fromDate)
      filter.createdAt.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) filter.createdAt.$lte = new Date(req.query.toDate);
  }
  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .populate("actor", "fullName email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ success: true, data: paginated(items, total, page, limit) });
};

module.exports = {
  getDriverApplication,
  listAccounts,
  listAdminDeliveries,
  listAuditLogs,
  listDriverApplications,
  reviewDriverApplication,
  updateAccountStatus,
};
