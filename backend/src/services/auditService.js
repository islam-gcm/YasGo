const { AuditLog } = require("../models/AuditLog");

const writeAudit = (req, { action, targetModel, targetId, changes }) =>
  AuditLog.create({
    actor: req.user.id,
    action,
    targetModel,
    targetId,
    changes,
    ip: req.ip,
    userAgent: req.get("user-agent") || "unknown",
  });

module.exports = { writeAudit };
