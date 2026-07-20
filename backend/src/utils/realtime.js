let io;

const setIo = (instance) => {
  io = instance;
};

const emitToAccount = (accountId, event, payload) => {
  io?.to(`account:${accountId}`).emit(event, payload);
};

const emitToDelivery = (deliveryId, event, payload) => {
  io?.to(`delivery:${deliveryId}`).emit(event, payload);
};

const emitToRequest = (requestId, event, payload) => {
  io?.to(`request:${requestId}`).emit(event, payload);
};

module.exports = { emitToAccount, emitToDelivery, emitToRequest, setIo };
