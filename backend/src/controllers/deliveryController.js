const { Delivery } = require("../models/Delivery");
const { LocationUpdate } = require("../models/LocationUpdate");
const { User } = require("../models/User");
const { ApiError } = require("../utils/ApiError");
const { distanceMeters } = require("../utils/geo");
const { getPagination, paginated } = require("../utils/pagination");
const { emitToAccount, emitToDelivery } = require("../utils/realtime");

const deliveryPopulate = (role) => [
  {
    path: "sender",
    select: "fullName avatarFile averageRating completedDeliveries phone",
  },
  {
    path: "driver",
    select: "fullName avatarFile averageRating completedDeliveries phone",
  },
  {
    path: "acceptedOffer",
    select:
      role === "driver" || role === "admin"
        ? "amountDA driverTakeDA yasgoTakeDA"
        : "amountDA",
  },
  {
    path: "request",
    populate: [
      { path: "pickup.wilaya", select: "code nameFr nameAr" },
      { path: "destination.wilaya", select: "code nameFr nameAr" },
    ],
  },
  {
    path: "trip",
    populate: {
      path: "vehicle",
      select: "make model year registrationNumber capacityKg",
    },
  },
];

const isParticipant = (delivery, user) =>
  user.role === "admin" ||
  delivery.sender.equals(user.id) ||
  delivery.driver.equals(user.id);

const loadDelivery = async (deliveryId) => {
  const delivery = await Delivery.findById(deliveryId);
  if (!delivery)
    throw new ApiError(
      404,
      "DELIVERY_NOT_FOUND",
      "The delivery was not found.",
    );
  return delivery;
};

const getArrivalEligibility = async (delivery) => {
  const latest = await LocationUpdate.findOne({ delivery: delivery.id }).sort({
    recordedAt: -1,
  });
  const radiusMeters = delivery.arrivalRadiusMeters;
  if (!latest) {
    return {
      latest: null,
      canMarkArrived: false,
      distanceMeters: null,
      radiusMeters,
      reason: "location_missing",
    };
  }
  if (delivery.status !== "in_transit") {
    return {
      latest,
      canMarkArrived: false,
      distanceMeters: null,
      radiusMeters,
      reason: "invalid_delivery_status",
    };
  }
  const maxAge = Number(process.env.TRACKING_MAX_AGE_MINUTES || 5) * 60 * 1000;
  const maxAccuracy = Number(process.env.TRACKING_MAX_ACCURACY_METERS || 100);
  const age = Date.now() - latest.recordedAt.getTime();
  if (age > maxAge) {
    return {
      latest,
      canMarkArrived: false,
      distanceMeters: null,
      radiusMeters,
      reason: "location_stale",
    };
  }
  if (latest.accuracyMeters > maxAccuracy) {
    return {
      latest,
      canMarkArrived: false,
      distanceMeters: null,
      radiusMeters,
      reason: "accuracy_too_low",
    };
  }
  const populatedDelivery = await delivery.populate("request");
  const meters = Math.round(
    distanceMeters(
      latest.location,
      populatedDelivery.request.destination.location,
    ),
  );
  return {
    latest,
    canMarkArrived: meters <= radiusMeters,
    distanceMeters: meters,
    radiusMeters,
    reason: meters <= radiusMeters ? null : "outside_arrival_radius",
  };
};

const listMyDeliveries = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const participantFilter =
    req.user.role === "driver"
      ? { driver: req.user.id }
      : { sender: req.user.id };
  if (req.query.status) participantFilter.status = req.query.status;
  const [items, total] = await Promise.all([
    Delivery.find(participantFilter)
      .populate(deliveryPopulate(req.user.role))
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Delivery.countDocuments(participantFilter),
  ]);
  res.json({ success: true, data: paginated(items, total, page, limit) });
};

const getDelivery = async (req, res) => {
  const delivery = await loadDelivery(req.params.deliveryId);
  if (!isParticipant(delivery, req.user)) {
    throw new ApiError(
      403,
      "DELIVERY_FORBIDDEN",
      "You cannot access this delivery.",
    );
  }
  await delivery.populate(deliveryPopulate(req.user.role));
  const latest = await LocationUpdate.findOne({ delivery: delivery.id }).sort({
    recordedAt: -1,
  });
  res.json({
    success: true,
    data: { delivery, latestTrackingAt: latest?.recordedAt || null },
  });
};

const updateDeliveryStatus = async (req, res) => {
  const delivery = await loadDelivery(req.params.deliveryId);
  if (!delivery.driver.equals(req.user.id)) {
    throw new ApiError(
      403,
      "DELIVERY_DRIVER_REQUIRED",
      "Only the assigned driver can update this delivery.",
    );
  }
  const nextStatus = req.validated.body.status;
  const transitions = {
    accepted: ["picked_up", "cancelled"],
    picked_up: ["in_transit"],
    in_transit: ["arrived"],
    arrived: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  if (!transitions[delivery.status].includes(nextStatus)) {
    throw new ApiError(
      409,
      "INVALID_DELIVERY_TRANSITION",
      `Cannot change ${delivery.status} to ${nextStatus}.`,
    );
  }

  if (nextStatus === "arrived") {
    const eligibility = await getArrivalEligibility(delivery);
    if (!eligibility.canMarkArrived) {
      const code =
        eligibility.reason === "outside_arrival_radius"
          ? "ARRIVAL_GEOFENCE_NOT_REACHED"
          : "ARRIVAL_LOCATION_INVALID";
      throw new ApiError(
        409,
        code,
        "Move closer to the destination before marking the delivery as arrived.",
        {
          distanceMeters: eligibility.distanceMeters,
          radiusMeters: eligibility.radiusMeters,
          reason: eligibility.reason,
        },
      );
    }
  }

  delivery.status = nextStatus;
  const timestampField = {
    picked_up: "pickedUpAt",
    arrived: "arrivedAt",
    delivered: "deliveredAt",
    cancelled: "cancelledAt",
  }[nextStatus];
  if (timestampField) delivery[timestampField] = new Date();
  await delivery.save();
  if (nextStatus === "delivered") {
    await User.updateMany(
      { _id: { $in: [delivery.sender, delivery.driver] } },
      { $inc: { completedDeliveries: 1 } },
    );
  }
  const payload = { deliveryId: delivery.id, status: delivery.status };
  emitToAccount(delivery.sender, "delivery.status.updated", payload);
  emitToAccount(delivery.driver, "delivery.status.updated", payload);
  emitToDelivery(delivery.id, "delivery.status.updated", payload);
  res.json({ success: true, data: { delivery: payload } });
};

const publishLocation = async (req, res) => {
  const delivery = await loadDelivery(req.params.deliveryId);
  if (!delivery.driver.equals(req.user.id)) {
    throw new ApiError(
      403,
      "DELIVERY_DRIVER_REQUIRED",
      "Only the assigned driver can publish location.",
    );
  }
  if (!["picked_up", "in_transit"].includes(delivery.status)) {
    throw new ApiError(
      409,
      "TRACKING_NOT_ACTIVE",
      "Tracking is allowed only during an active trip.",
    );
  }
  const input = req.validated.body;
  if (input.recordedAt > new Date(Date.now() + 60 * 1000)) {
    throw new ApiError(
      422,
      "LOCATION_TIME_INVALID",
      "The tracking timestamp cannot be in the future.",
    );
  }
  const location = await LocationUpdate.create({
    delivery: delivery.id,
    driver: req.user.id,
    ...input,
  });
  const eligibility = await getArrivalEligibility(delivery);
  const payload = {
    deliveryId: delivery.id,
    location: location.location,
    accuracyMeters: location.accuracyMeters,
    recordedAt: location.recordedAt,
  };
  emitToAccount(delivery.sender, "delivery.location.updated", payload);
  emitToDelivery(delivery.id, "delivery.location.updated", payload);
  emitToAccount(delivery.driver, "delivery.arrival-eligibility.updated", {
    deliveryId: delivery.id,
    ...eligibility,
    latest: undefined,
  });
  res
    .status(201)
    .json({
      success: true,
      data: { location: payload, arrivalEligibility: eligibility },
    });
};

const getLatestLocation = async (req, res) => {
  const delivery = await loadDelivery(req.params.deliveryId);
  if (!isParticipant(delivery, req.user)) {
    throw new ApiError(
      403,
      "DELIVERY_FORBIDDEN",
      "You cannot access this tracking data.",
    );
  }
  const eligibility = await getArrivalEligibility(delivery);
  if (!eligibility.latest)
    throw new ApiError(
      404,
      "LOCATION_NOT_FOUND",
      "No tracking location was found.",
    );
  const maxAge = Number(process.env.TRACKING_MAX_AGE_MINUTES || 5) * 60 * 1000;
  res.json({
    success: true,
    data: {
      location: eligibility.latest.location,
      accuracyMeters: eligibility.latest.accuracyMeters,
      recordedAt: eligibility.latest.recordedAt,
      isStale: Date.now() - eligibility.latest.recordedAt.getTime() > maxAge,
      arrivalEligibility: {
        canMarkArrived: eligibility.canMarkArrived,
        distanceMeters: eligibility.distanceMeters,
        radiusMeters: eligibility.radiusMeters,
        reason: eligibility.reason,
      },
    },
  });
};

const listLocationHistory = async (req, res) => {
  const delivery = await loadDelivery(req.params.deliveryId);
  if (!isParticipant(delivery, req.user)) {
    throw new ApiError(
      403,
      "DELIVERY_FORBIDDEN",
      "You cannot access this tracking data.",
    );
  }
  const { page, limit, skip } = getPagination(req.query);
  const filter = { delivery: delivery.id };
  const [items, total] = await Promise.all([
    LocationUpdate.find(filter)
      .sort({ recordedAt: -1 })
      .skip(skip)
      .limit(limit),
    LocationUpdate.countDocuments(filter),
  ]);
  res.json({ success: true, data: paginated(items, total, page, limit) });
};

module.exports = {
  getArrivalEligibility,
  getDelivery,
  getLatestLocation,
  listLocationHistory,
  listMyDeliveries,
  publishLocation,
  updateDeliveryStatus,
};
