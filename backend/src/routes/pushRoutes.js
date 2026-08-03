const { Router } = require("express");
const { z } = require("zod");
const { PushSubscription } = require("../models/PushSubscription");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const { getVapidPublicKey } = require("../services/pushService");

const pushSubscriptionSchema = z
  .object({
    endpoint: z.string().url(),
    keys: z
      .object({
        p256dh: z.string().min(1),
        auth: z.string().min(1),
      })
      .strict(),
  })
  .strict();

const subscribe = async (req, res) => {
  const input = req.validated.body;
  await PushSubscription.findOneAndUpdate(
    { endpoint: input.endpoint },
    { user: req.user.id, endpoint: input.endpoint, keys: input.keys },
    { upsert: true, new: true },
  );
  res.status(201).json({ success: true, data: { message: "Push subscription saved." } });
};

const unsubscribe = async (req, res) => {
  const input = req.validated.body;
  await PushSubscription.deleteOne({ user: req.user.id, endpoint: input.endpoint });
  res.status(204).send();
};

const getPublicKey = (_req, res) => {
  const key = getVapidPublicKey();
  if (!key) return res.status(503).json({ success: false, error: { code: "PUSH_NOT_CONFIGURED", message: "Push notifications are not configured." } });
  res.json({ success: true, data: { vapidPublicKey: key } });
};

const pushRouter = Router();
pushRouter.get("/vapid-public-key", getPublicKey);
pushRouter.use(authenticate);
pushRouter.post("/subscribe", validate(pushSubscriptionSchema), subscribe);
pushRouter.delete("/subscribe", validate(pushSubscriptionSchema), unsubscribe);

module.exports = { pushRouter };
