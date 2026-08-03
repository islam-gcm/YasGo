const webpush = require("web-push");
const { PushSubscription } = require("../models/PushSubscription");

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const vapidSubject = process.env.VAPID_SUBJECT || "mailto:admin@yasgo.dz";

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
}

const sendPushToUser = async (userId, payload) => {
  if (!vapidPublicKey || !vapidPrivateKey) return;

  const subscriptions = await PushSubscription.find({ user: userId });
  const expiredIds = [];

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
          typeof payload === "string" ? payload : JSON.stringify(payload),
        );
      } catch (error) {
        if (error.statusCode === 410 || error.statusCode === 404) {
          expiredIds.push(sub._id);
        }
      }
    }),
  );

  if (expiredIds.length) {
    await PushSubscription.deleteMany({ _id: { $in: expiredIds } });
  }
};

const getVapidPublicKey = () => vapidPublicKey || null;

module.exports = { getVapidPublicKey, sendPushToUser };
