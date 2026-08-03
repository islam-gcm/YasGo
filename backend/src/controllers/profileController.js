const { DriverApplication } = require("../models/DriverApplication");
const { Review } = require("../models/Review");
const { User } = require("../models/User");
const { Vehicle } = require("../models/Vehicle");
const { ApiError } = require("../utils/ApiError");
const { getPagination, paginated } = require("../utils/pagination");

const getProfile = async (req, res) => {
  const user = await User.findOne({ _id: req.params.accountId, status: "active" });
  if (!user) throw new ApiError(404, "PROFILE_NOT_FOUND", "The profile was not found.");

  let isVerifiedDriver = false;
  let vehicleSummary = null;
  if (user.role === "driver") {
    const application = await DriverApplication.findOne({ driver: user.id, status: "approved" });
    isVerifiedDriver = Boolean(application);
    if (application) {
      const vehicle = await Vehicle.findById(application.vehicle);
      if (vehicle) {
        vehicleSummary = {
          make: vehicle.make,
          model: vehicle.model,
          year: vehicle.year,
          capacityKg: vehicle.capacityKg,
          hasRefrigeration: vehicle.hasRefrigeration,
        };
      }
    }
  }

  res.json({
    success: true,
    data: {
      profile: {
        id: user.id,
        fullName: user.fullName,
        avatarUrl: user.avatarFile ? `/api/v1/uploads/${user.avatarFile}` : null,
        role: user.role,
        averageRating: user.averageRating,
        completedDeliveries: user.completedDeliveries,
        isVerifiedDriver,
        vehicleSummary,
      },
    },
  });
};

const listProfileReviews = async (req, res) => {
  const exists = await User.exists({ _id: req.params.accountId, status: "active" });
  if (!exists) throw new ApiError(404, "PROFILE_NOT_FOUND", "The profile was not found.");

  const { page, limit, skip } = getPagination(req.query);
  const filter = { reviewedUser: req.params.accountId };
  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate("reviewer", "fullName avatarFile role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments(filter),
  ]);

  res.json({ success: true, data: paginated(reviews, total, page, limit) });
};

module.exports = { getProfile, listProfileReviews };
