const { Router } = require("express");
const {
  getDriverApplication,
  listAccounts,
  listAdminDeliveries,
  listAuditLogs,
  listDriverApplications,
  reviewDriverApplication,
  updateAccountStatus,
} = require("../controllers/adminController");
const { authenticate } = require("../middleware/authenticate");
const { authorizeRoles } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { accountStatusSchema, applicationDecisionSchema } = require("../validators/resourceValidators");

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles("admin"));
adminRouter.get("/driver-applications", listDriverApplications);
adminRouter.get("/driver-applications/:applicationId", getDriverApplication);
adminRouter.patch(
  "/driver-applications/:applicationId",
  validate(applicationDecisionSchema),
  reviewDriverApplication,
);
adminRouter.get("/accounts", listAccounts);
adminRouter.patch("/accounts/:accountId", validate(accountStatusSchema), updateAccountStatus);
adminRouter.get("/deliveries", listAdminDeliveries);
adminRouter.get("/audit-logs", listAuditLogs);

module.exports = { adminRouter };
