const { Server } = require("socket.io");
const { Delivery } = require("./models/Delivery");
const { DeliveryRequest } = require("./models/DeliveryRequest");
const { Offer } = require("./models/Offer");
const { User } = require("./models/User");
const { verifyAccessToken } = require("./utils/accessToken");
const { setIo } = require("./utils/realtime");
const { clientOriginMiddleware } = require("./config/clientOrigins");

const socketError = (code, message) => ({ success: false, error: { code, message } });

const initializeSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: clientOriginMiddleware,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (!user || user.status !== "active" || user.authVersion !== payload.ver) {
        return next(new Error("unauthorized"));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`account:${socket.user.id}`);

    socket.on("delivery.subscribe", async ({ deliveryId } = {}, acknowledge = () => {}) => {
      try {
        const delivery = await Delivery.findById(deliveryId);
        const allowed =
          delivery &&
          (socket.user.role === "admin" ||
            delivery.sender.equals(socket.user.id) ||
            delivery.driver.equals(socket.user.id));
        if (!allowed) return acknowledge(socketError("SUBSCRIPTION_FORBIDDEN", "Subscription denied."));
        await socket.join(`delivery:${deliveryId}`);
        return acknowledge({ success: true });
      } catch {
        return acknowledge(socketError("SUBSCRIPTION_FAILED", "Subscription failed."));
      }
    });

    socket.on("request.subscribe", async ({ requestId } = {}, acknowledge = () => {}) => {
      try {
        const deliveryRequest = await DeliveryRequest.findById(requestId);
        const negotiating = await Offer.exists({ deliveryRequest: requestId, driver: socket.user.id });
        const allowed =
          deliveryRequest &&
          (socket.user.role === "admin" || deliveryRequest.sender.equals(socket.user.id) || negotiating);
        if (!allowed) return acknowledge(socketError("SUBSCRIPTION_FORBIDDEN", "Subscription denied."));
        await socket.join(`request:${requestId}`);
        return acknowledge({ success: true });
      } catch {
        return acknowledge(socketError("SUBSCRIPTION_FAILED", "Subscription failed."));
      }
    });

    socket.on("delivery.unsubscribe", ({ deliveryId } = {}) => socket.leave(`delivery:${deliveryId}`));
    socket.on("request.unsubscribe", ({ requestId } = {}) => socket.leave(`request:${requestId}`));
  });

  setIo(io);
  return io;
};

module.exports = { initializeSocket };
