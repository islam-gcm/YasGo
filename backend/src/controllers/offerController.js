const { Delivery } = require("../models/Delivery");
const { DeliveryRequest } = require("../models/DeliveryRequest");
const { Offer } = require("../models/Offer");
const { ApiError } = require("../utils/ApiError");
const { getPagination, paginated } = require("../utils/pagination");
const { emitToAccount, emitToRequest } = require("../utils/realtime");
const {
  calculatePriceEstimate,
  splitAmount,
} = require("../services/pricingService");
const { immediateRequestWaitMinutes } = require("../services/matchingService");

const offerTtlMilliseconds = () =>
  Number(process.env.OFFER_TTL_HOURS || 24) * 60 * 60 * 1000;

const serializeId = (value) => {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (value._id && value._id !== value) return serializeId(value._id);
  return value.toString();
};

const serializeOffer = (offer, includeCommission = false, senderId = null) => ({
  id: serializeId(offer._id || offer.id),
  requestId: serializeId(offer.deliveryRequest),
  tripId: serializeId(offer.trip),
  driverId: serializeId(offer.driver),
  senderId: serializeId(senderId || offer.deliveryRequest?.sender),
  createdById: serializeId(offer.createdBy),
  respondsToId: serializeId(offer.respondsTo),
  amountDA: offer.amountDA,
  ...(includeCommission
    ? {
        driverTakeDA: offer.driverTakeDA,
        yasgoTakeDA: offer.yasgoTakeDA,
      }
    : {}),
  status: offer.status,
  closedReason: offer.closedReason || null,
  expiresAt: offer.expiresAt,
  closedAt: offer.closedAt || null,
  createdAt: offer.createdAt,
});

const canViewCommission = (user) =>
  user.role === "driver" || user.role === "admin";

const expireOffersForRequest = async (requestId) => {
  const now = new Date();
  const expired = await Offer.find({
    deliveryRequest: requestId,
    status: "pending",
    expiresAt: { $lte: now },
  });
  if (expired.length) {
    await Offer.updateMany(
      { _id: { $in: expired.map((offer) => offer.id) }, status: "pending" },
      { $set: { status: "expired", closedAt: now } },
    );
    for (const offer of expired) {
      const payload = {
        offerId: offer.id,
        requestId: requestId.toString(),
        status: "expired",
      };
      emitToAccount(offer.driver, "offer.expired", payload);
      emitToRequest(requestId, "offer.expired", payload);
    }
  }
  const pending = await Offer.exists({
    deliveryRequest: requestId,
    status: "pending",
  });
  if (!pending) {
    await DeliveryRequest.updateOne(
      { _id: requestId, status: "negotiating" },
      { $set: { status: "pending" } },
    );
  }
};

const assertActionable = async (offer) => {
  if (offer.status === "pending" && offer.expiresAt <= new Date()) {
    offer.status = "expired";
    offer.closedAt = new Date();
    await offer.save();
    await expireOffersForRequest(offer.deliveryRequest);
    throw new ApiError(409, "OFFER_EXPIRED", "This offer has expired.");
  }
  if (offer.status !== "pending") {
    throw new ApiError(
      409,
      "OFFER_NOT_ACTIONABLE",
      "This offer can no longer be changed.",
    );
  }
};

const loadOfferContext = async (offerId) => {
  const offer = await Offer.findById(offerId);
  if (!offer)
    throw new ApiError(404, "OFFER_NOT_FOUND", "The offer was not found.");
  const deliveryRequest = await DeliveryRequest.findById(offer.deliveryRequest);
  if (!deliveryRequest)
    throw new ApiError(
      404,
      "REQUEST_NOT_FOUND",
      "The delivery request was not found.",
    );
  return { deliveryRequest, offer };
};

const assertParticipant = (req, offer, deliveryRequest) => {
  const isSender = deliveryRequest.sender.equals(req.user.id);
  const isDriver = offer.driver.equals(req.user.id);
  if (!isSender && !isDriver && req.user.role !== "admin") {
    throw new ApiError(
      403,
      "OFFER_FORBIDDEN",
      "You are not part of this negotiation.",
    );
  }
  return { isDriver, isSender };
};

const createInitialOffer = async (req, res) => {
  const requestId = req.params.requestId;
  await expireOffersForRequest(requestId);
  const input = req.validated.body;
  const { estimate, deliveryRequest, trip } = await calculatePriceEstimate({
    requestId,
    tripId: input.tripId,
    driverId: req.user.id,
  });
  if (
    deliveryRequest.status === "pending" &&
    deliveryRequest.publicationMode === "now" &&
    deliveryRequest.matchingExpiresAt &&
    deliveryRequest.matchingExpiresAt <= new Date()
  ) {
    deliveryRequest.matchingStatus = "no_drivers";
    await deliveryRequest.save();
    throw new ApiError(
      409,
      "MATCHING_WINDOW_EXPIRED",
      `No drivers nearby after ${immediateRequestWaitMinutes()} minutes. Try publishing this request again for a later pickup time.`,
    );
  }
  if (input.amountDA < estimate.minimum || input.amountDA > estimate.maximum) {
    throw new ApiError(
      422,
      "OFFER_OUTSIDE_PRICE_RANGE",
      "The offer must be inside the permitted price range.",
      {
        minimum: estimate.minimum,
        maximum: estimate.maximum,
      },
    );
  }
  const existing = await Offer.exists({
    deliveryRequest: requestId,
    driver: req.user.id,
    status: "pending",
  });
  if (existing)
    throw new ApiError(
      409,
      "PENDING_OFFER_EXISTS",
      "This driver already has a pending offer.",
    );

  const offer = await Offer.create({
    deliveryRequest: requestId,
    trip: trip.id,
    driver: req.user.id,
    createdBy: req.user.id,
    ...splitAmount(input.amountDA),
    expiresAt: new Date(Date.now() + offerTtlMilliseconds()),
  });
  if (deliveryRequest.status === "pending") {
    deliveryRequest.status = "negotiating";
    await deliveryRequest.save();
  }
  const publicPayload = { offer: serializeOffer(offer, false, deliveryRequest.sender) };
  emitToAccount(deliveryRequest.sender, "offer.created", publicPayload);
  emitToRequest(requestId, "offer.created", publicPayload);
  res.status(201).json({
    success: true,
    data: { offer: serializeOffer(offer, true, deliveryRequest.sender) },
  });
};

const listRequestOffers = async (req, res) => {
  const deliveryRequest = await DeliveryRequest.findById(req.params.requestId);
  if (!deliveryRequest)
    throw new ApiError(
      404,
      "REQUEST_NOT_FOUND",
      "The delivery request was not found.",
    );
  const hasOffer = await Offer.exists({
    deliveryRequest: deliveryRequest.id,
    driver: req.user.id,
  });
  if (
    !deliveryRequest.sender.equals(req.user.id) &&
    !hasOffer &&
    req.user.role !== "admin"
  ) {
    throw new ApiError(
      403,
      "OFFER_FORBIDDEN",
      "You are not part of this negotiation.",
    );
  }
  await expireOffersForRequest(deliveryRequest.id);
  const offers = await Offer.find({ deliveryRequest: deliveryRequest.id }).sort(
    { createdAt: 1 },
  );
  res.json({
    success: true,
    data: {
      offers: offers.map((offer) =>
        serializeOffer(offer, canViewCommission(req.user), deliveryRequest.sender),
      ),
    },
  });
};

const listMyOffers = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const ownedRequestIds = await DeliveryRequest.find({
    sender: req.user.id,
  }).distinct("_id");
  const filter = {
    $or: [
      { driver: req.user.id },
      { createdBy: req.user.id },
      { deliveryRequest: { $in: ownedRequestIds } },
    ],
  };
  const requestIds = await Offer.find(filter).distinct("deliveryRequest");
  await Promise.all(requestIds.map(expireOffersForRequest));
  const [offers, total] = await Promise.all([
    Offer.find(filter)
      .populate("deliveryRequest", "sender")
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit),
    Offer.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: paginated(
      offers.map((offer) =>
        serializeOffer(offer, canViewCommission(req.user), offer.deliveryRequest?.sender),
      ),
      total,
      page,
      limit,
    ),
  });
};

const getOffer = async (req, res) => {
  const { deliveryRequest, offer } = await loadOfferContext(req.params.offerId);
  assertParticipant(req, offer, deliveryRequest);
  await expireOffersForRequest(deliveryRequest.id);
  const refreshed = await Offer.findById(offer.id);
  res.json({
    success: true,
    data: {
      offer: serializeOffer(refreshed, canViewCommission(req.user), deliveryRequest.sender),
    },
  });
};

const getOfferPriceRange = async (req, res) => {
  const { deliveryRequest, offer } = await loadOfferContext(req.params.offerId);
  assertParticipant(req, offer, deliveryRequest);
  await assertActionable(offer);
  const { estimate } = await calculatePriceEstimate({
    requestId: deliveryRequest.id,
    tripId: offer.trip,
    driverId: offer.driver,
  });
  res.json({
    success: true,
    data: { priceRange: estimate },
  });
};

const createCounteroffer = async (req, res) => {
  const { deliveryRequest, offer } = await loadOfferContext(req.params.offerId);
  assertParticipant(req, offer, deliveryRequest);
  await assertActionable(offer);
  if (offer.createdBy.equals(req.user.id)) {
    throw new ApiError(
      403,
      "COUNTEROFFER_TURN_INVALID",
      "The other participant must respond to this offer.",
    );
  }
  const { estimate } = await calculatePriceEstimate({
    requestId: deliveryRequest.id,
    tripId: offer.trip,
    driverId: offer.driver,
  });
  const amountDA = req.validated.body.amountDA;
  if (amountDA < estimate.minimum || amountDA > estimate.maximum) {
    throw new ApiError(
      422,
      "OFFER_OUTSIDE_PRICE_RANGE",
      "The counteroffer must be inside the permitted range.",
      {
        minimum: estimate.minimum,
        maximum: estimate.maximum,
      },
    );
  }

  const changed = await Offer.updateOne(
    { _id: offer.id, status: "pending" },
    {
      $set: {
        status: "superseded",
        closedReason: "countered",
        closedAt: new Date(),
      },
    },
  );
  if (!changed.modifiedCount)
    throw new ApiError(
      409,
      "OFFER_NOT_ACTIONABLE",
      "The offer changed before your response.",
    );
  let counteroffer;
  try {
    counteroffer = await Offer.create({
      deliveryRequest: deliveryRequest.id,
      trip: offer.trip,
      driver: offer.driver,
      createdBy: req.user.id,
      respondsTo: offer.id,
      ...splitAmount(amountDA),
      expiresAt: new Date(Date.now() + offerTtlMilliseconds()),
    });
  } catch (error) {
    await Offer.updateOne(
      { _id: offer.id, status: "superseded", closedReason: "countered" },
      { $set: { status: "pending" }, $unset: { closedReason: 1, closedAt: 1 } },
    );
    throw error;
  }
  const otherAccountId = deliveryRequest.sender.equals(req.user.id)
    ? offer.driver
    : deliveryRequest.sender;
  const publicPayload = {
    offer: serializeOffer(counteroffer, false, deliveryRequest.sender),
    supersededOfferId: offer.id,
  };
  const recipientIsDriver = deliveryRequest.sender.equals(req.user.id);
  emitToAccount(otherAccountId, "offer.countered", {
    ...publicPayload,
    offer: serializeOffer(counteroffer, recipientIsDriver, deliveryRequest.sender),
  });
  emitToRequest(deliveryRequest.id, "offer.countered", publicPayload);
  res.status(201).json({
    success: true,
    data: {
      ...publicPayload,
      offer: serializeOffer(counteroffer, canViewCommission(req.user), deliveryRequest.sender),
    },
  });
};

const decideOffer = async (req, res) => {
  const { deliveryRequest, offer } = await loadOfferContext(req.params.offerId);
  assertParticipant(req, offer, deliveryRequest);
  await assertActionable(offer);
  if (offer.createdBy.equals(req.user.id)) {
    throw new ApiError(
      403,
      "OFFER_RESPONSE_TURN_INVALID",
      "The other participant must respond to this offer.",
    );
  }
  const { status } = req.validated.body;
  if (status === "declined") {
    offer.status = "declined";
    offer.closedReason = "participant_declined";
    offer.closedAt = new Date();
    await offer.save();
    await expireOffersForRequest(deliveryRequest.id);
    const publicPayload = { offer: serializeOffer(offer, false, deliveryRequest.sender) };
    const creatorIsDriver = offer.driver.equals(offer.createdBy);
    emitToAccount(offer.createdBy, "offer.updated", {
      offer: serializeOffer(offer, creatorIsDriver, deliveryRequest.sender),
    });
    emitToRequest(deliveryRequest.id, "offer.updated", publicPayload);
    return res.json({
      success: true,
      data: {
        offer: serializeOffer(offer, canViewCommission(req.user), deliveryRequest.sender),
      },
    });
  }

  const accepted = await Offer.findOneAndUpdate(
    { _id: offer.id, status: "pending", expiresAt: { $gt: new Date() } },
    { $set: { status: "accepted", closedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!accepted)
    throw new ApiError(
      409,
      "OFFER_NOT_ACTIONABLE",
      "The offer changed before your response.",
    );

  const requestClaim = await DeliveryRequest.updateOne(
    { _id: deliveryRequest.id, status: { $in: ["pending", "negotiating"] } },
    { $set: { status: "accepted" } },
  );
  if (!requestClaim.modifiedCount) {
    await Offer.updateOne(
      { _id: accepted.id, status: "accepted" },
      { $set: { status: "pending" }, $unset: { closedAt: 1 } },
    );
    throw new ApiError(
      409,
      "REQUEST_NOT_AVAILABLE",
      "The delivery request is no longer available.",
    );
  }

  try {
    const delivery = await Delivery.create({
      request: deliveryRequest.id,
      sender: deliveryRequest.sender,
      driver: offer.driver,
      trip: offer.trip,
      acceptedOffer: offer.id,
      arrivalRadiusMeters: Number(process.env.ARRIVAL_RADIUS_METERS || 500),
    });
    await Offer.updateMany(
      {
        deliveryRequest: deliveryRequest.id,
        _id: { $ne: offer.id },
        status: "pending",
      },
      {
        $set: {
          status: "superseded",
          closedReason: "competing_offer",
          closedAt: new Date(),
        },
      },
    );
    const deliveryData = { id: delivery.id, status: delivery.status };
    const publicData = {
      offer: serializeOffer(accepted, false, deliveryRequest.sender),
      delivery: deliveryData,
    };
    emitToAccount(deliveryRequest.sender, "offer.updated", publicData);
    emitToAccount(offer.driver, "offer.updated", {
      offer: serializeOffer(accepted, true, deliveryRequest.sender),
      delivery: deliveryData,
    });
    emitToRequest(deliveryRequest.id, "offer.updated", publicData);
    emitToAccount(deliveryRequest.sender, "delivery.created", publicData);
    emitToAccount(offer.driver, "delivery.created", {
      offer: serializeOffer(accepted, true, deliveryRequest.sender),
      delivery: deliveryData,
    });
    emitToRequest(deliveryRequest.id, "delivery.created", publicData);
    return res.json({
      success: true,
      data: {
        ...publicData,
        offer: serializeOffer(accepted, canViewCommission(req.user), deliveryRequest.sender),
      },
    });
  } catch (error) {
    const existingDelivery = await Delivery.exists({
      request: deliveryRequest.id,
    });
    if (existingDelivery) {
      await Offer.updateOne(
        { _id: accepted.id },
        {
          $set: {
            status: "superseded",
            closedReason: "competing_offer",
            closedAt: new Date(),
          },
        },
      );
    } else {
      await Promise.all([
        Offer.updateOne(
          { _id: accepted.id, status: "accepted" },
          { $set: { status: "pending" }, $unset: { closedAt: 1 } },
        ),
        DeliveryRequest.updateOne(
          { _id: deliveryRequest.id, status: "accepted" },
          { $set: { status: "negotiating" } },
        ),
      ]);
    }
    throw error;
  }
};

module.exports = {
  createCounteroffer,
  createInitialOffer,
  decideOffer,
  expireOffersForRequest,
  getOffer,
  getOfferPriceRange,
  listMyOffers,
  listRequestOffers,
};
