const { Delivery } = require("../models/Delivery");
const { Review } = require("../models/Review");
const { User } = require("../models/User");
const { ApiError } = require("../utils/ApiError");
const { emitToAccount } = require("../utils/realtime");

const createReview = async (req, res) => {
  const delivery = await Delivery.findById(req.params.deliveryId);
  if (!delivery) throw new ApiError(404, "DELIVERY_NOT_FOUND", "The delivery was not found.");
  if (delivery.status !== "delivered") {
    throw new ApiError(409, "DELIVERY_NOT_COMPLETED", "Reviews are allowed only after delivery.");
  }
  const isSender = delivery.sender.equals(req.user.id);
  const isDriver = delivery.driver.equals(req.user.id);
  if (!isSender && !isDriver) throw new ApiError(403, "REVIEW_FORBIDDEN", "You did not participate in this delivery.");
  const reviewedUser = isSender ? delivery.driver : delivery.sender;
  const review = await Review.create({
    delivery: delivery.id,
    reviewer: req.user.id,
    reviewedUser,
    ...req.validated.body,
  });
  const [stats] = await Review.aggregate([
    { $match: { reviewedUser } },
    { $group: { _id: "$reviewedUser", average: { $avg: "$rating" } } },
  ]);
  await User.updateOne({ _id: reviewedUser }, { $set: { averageRating: Math.round(stats.average * 10) / 10 } });
  emitToAccount(reviewedUser, "review.created", { reviewId: review.id, deliveryId: delivery.id });
  res.status(201).json({ success: true, data: { review } });
};

module.exports = { createReview };
