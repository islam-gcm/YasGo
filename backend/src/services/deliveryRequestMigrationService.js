const { DeliveryRequest } = require("../models/DeliveryRequest");
const {
  immediateRequestExpiry,
} = require("./matchingService");

const LEGACY_IMMEDIATE_THRESHOLD_MS = 5 * 60 * 1000;
const MIGRATION_BATCH_SIZE = 500;

const normalizeLegacyDeliveryRequests = async () => {
  const cursor = DeliveryRequest.find({ publicationMode: { $exists: false } })
    .select(
      "_id createdAt preferredDate publishedAt matchingExpiresAt matchingStatus status",
    )
    .lean()
    .cursor();
  let migrated = 0;
  let operations = [];

  const flush = async () => {
    if (!operations.length) return;
    await DeliveryRequest.bulkWrite(operations, { ordered: false });
    operations = [];
  };

  for await (const request of cursor) {
    const publishedAt = new Date(request.publishedAt || request.createdAt);
    const pickupDelay =
      new Date(request.preferredDate).getTime() - publishedAt.getTime();
    const publicationMode =
      pickupDelay <= LEGACY_IMMEDIATE_THRESHOLD_MS ? "now" : "scheduled";
    const matchingExpiresAt =
      publicationMode === "now"
        ? new Date(
            request.matchingExpiresAt || immediateRequestExpiry(publishedAt),
          )
        : undefined;
    const matchingStatus =
      publicationMode === "now" &&
      request.status === "pending" &&
      matchingExpiresAt <= new Date()
        ? "no_drivers"
        : request.matchingStatus || "open";

    operations.push({
      updateOne: {
        filter: { _id: request._id, publicationMode: { $exists: false } },
        update: {
          $set: {
            publicationMode,
            publishedAt,
            matchingStatus,
            ...(matchingExpiresAt ? { matchingExpiresAt } : {}),
          },
        },
      },
    });
    migrated += 1;
    if (operations.length >= MIGRATION_BATCH_SIZE) await flush();
  }
  await flush();
  return migrated;
};

module.exports = { normalizeLegacyDeliveryRequests };
