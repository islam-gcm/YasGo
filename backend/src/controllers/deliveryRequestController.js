const { Delivery } = require("../models/Delivery");
const { DeliveryRequest } = require("../models/DeliveryRequest");
const { Offer } = require("../models/Offer");
const { ApiError } = require("../utils/ApiError");
const { getPagination, paginated } = require("../utils/pagination");
const { emitToAccount, emitToRequest } = require("../utils/realtime");
const { buildStop, findOwnedFile, findWilaya } = require("../services/resourceService");

const requestPopulate = [
  { path: "pickup.wilaya", select: "code nameAr nameFr center" },
  { path: "destination.wilaya", select: "code nameAr nameFr center" },
  { path: "sender", select: "fullName avatarFile averageRating completedDeliveries" },
];

const createDeliveryRequest = async (req, res) => {
  const input = req.validated.body;
  if (input.imageFileId) await findOwnedFile(req.user.id, input.imageFileId, "product_image");
  const [pickup, destination] = await Promise.all([buildStop(input.pickup), buildStop(input.destination)]);
  const deliveryRequest = await DeliveryRequest.create({
    sender: req.user.id,
    pickup,
    destination,
    productDescription: input.productDescription,
    category: input.category,
    weightKg: input.weightKg,
    dimensions: input.dimensions,
    imageFile: input.imageFileId,
    preferredDate: input.preferredDate,
  });
  await deliveryRequest.populate(requestPopulate);
  res.status(201).json({ success: true, data: { request: deliveryRequest } });
};

const listMyDeliveryRequests = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { sender: req.user.id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.fromDate || req.query.toDate) {
    filter.preferredDate = {};
    if (req.query.fromDate) filter.preferredDate.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) filter.preferredDate.$lte = new Date(req.query.toDate);
  }
  if (req.query.pickupWilayaCode) filter["pickup.wilaya"] = (await findWilaya(req.query.pickupWilayaCode)).id;
  if (req.query.destinationWilayaCode) {
    filter["destination.wilaya"] = (await findWilaya(req.query.destinationWilayaCode)).id;
  }
  const [items, total] = await Promise.all([
    DeliveryRequest.find(filter).populate(requestPopulate).sort({ createdAt: -1 }).skip(skip).limit(limit),
    DeliveryRequest.countDocuments(filter),
  ]);
  res.json({ success: true, data: paginated(items, total, page, limit) });
};

const getDeliveryRequest = async (req, res) => {
  const deliveryRequest = await DeliveryRequest.findById(req.params.requestId).populate(requestPopulate);
  if (!deliveryRequest) throw new ApiError(404, "REQUEST_NOT_FOUND", "The delivery request was not found.");
  const isOwner = deliveryRequest.sender._id.equals(req.user.id);
  const isNegotiatingDriver = await Offer.exists({
    deliveryRequest: deliveryRequest.id,
    driver: req.user.id,
  });
  if (!isOwner && !isNegotiatingDriver && req.user.role !== "admin") {
    throw new ApiError(403, "REQUEST_FORBIDDEN", "You cannot access this delivery request.");
  }
  res.json({ success: true, data: { request: deliveryRequest } });
};

const updateDeliveryRequest = async (req, res) => {
  const deliveryRequest = await DeliveryRequest.findOne({ _id: req.params.requestId, sender: req.user.id });
  if (!deliveryRequest) throw new ApiError(404, "REQUEST_NOT_FOUND", "The delivery request was not found.");
  if (!["pending", "negotiating"].includes(deliveryRequest.status)) {
    throw new ApiError(409, "REQUEST_NOT_EDITABLE", "This delivery request can no longer be edited.");
  }
  const input = req.validated.body;
  if (input.pickup) deliveryRequest.pickup = await buildStop(input.pickup);
  if (input.destination) deliveryRequest.destination = await buildStop(input.destination);
  if (input.imageFileId === null) deliveryRequest.imageFile = undefined;
  else if (input.imageFileId) {
    await findOwnedFile(req.user.id, input.imageFileId, "product_image");
    deliveryRequest.imageFile = input.imageFileId;
  }
  for (const field of ["productDescription", "category", "weightKg", "dimensions", "preferredDate"]) {
    if (input[field] !== undefined) deliveryRequest[field] = input[field];
  }
  await deliveryRequest.save();
  await deliveryRequest.populate(requestPopulate);
  res.json({ success: true, data: { request: deliveryRequest } });
};

const cancelDeliveryRequest = async (req, res) => {
  const deliveryRequest = await DeliveryRequest.findOne({ _id: req.params.requestId, sender: req.user.id });
  if (!deliveryRequest) throw new ApiError(404, "REQUEST_NOT_FOUND", "The delivery request was not found.");
  if (await Delivery.exists({ request: deliveryRequest.id })) {
    throw new ApiError(409, "REQUEST_ALREADY_ACCEPTED", "The accepted request must be cancelled as a delivery.");
  }
  const driverIds = await Offer.find({ deliveryRequest: deliveryRequest.id, status: "pending" }).distinct("driver");
  const cancelled = await DeliveryRequest.findOneAndUpdate(
    { _id: deliveryRequest.id, sender: req.user.id, status: { $in: ["pending", "negotiating"] } },
    { $set: { status: "cancelled" } },
    { returnDocument: "after" },
  );
  if (!cancelled) {
    if (await Delivery.exists({ request: deliveryRequest.id })) {
      throw new ApiError(409, "REQUEST_ALREADY_ACCEPTED", "The accepted request must be cancelled as a delivery.");
    }
    throw new ApiError(409, "REQUEST_NOT_CANCELLABLE", "This delivery request cannot be cancelled.");
  }
  await Offer.updateMany(
    { deliveryRequest: deliveryRequest.id, status: "pending" },
    { $set: { status: "declined", closedReason: "request_cancelled", closedAt: new Date() } },
  );
  const payload = { requestId: cancelled.id, status: "cancelled" };
  for (const driverId of driverIds) emitToAccount(driverId, "request.cancelled", payload);
  emitToRequest(cancelled.id, "request.cancelled", payload);
  res.status(204).send();
};

module.exports = {
  cancelDeliveryRequest,
  createDeliveryRequest,
  getDeliveryRequest,
  listMyDeliveryRequests,
  updateDeliveryRequest,
};
