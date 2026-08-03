const { DriverApplication } = require("../models/DriverApplication");
const { Vehicle } = require("../models/Vehicle");
const { ApiError } = require("../utils/ApiError");
const { findOwnedFile } = require("../services/resourceService");

const validateApplicationInput = async (driverId, input) => {
  const minimumIssueDate = new Date();
  minimumIssueDate.setFullYear(minimumIssueDate.getFullYear() - 2);
  if (input.licenceIssuedAt > minimumIssueDate) {
    throw new ApiError(
      422,
      "LICENCE_TOO_RECENT",
      "The driving licence must be at least two years old.",
    );
  }

  const [vehicle] = await Promise.all([
    Vehicle.findOne({ _id: input.vehicleId, driver: driverId, isActive: true }),
    findOwnedFile(driverId, input.driverLicenseFileId, "driver_license"),
    findOwnedFile(driverId, input.criminalRecordFileId, "criminal_record"),
  ]);
  if (!vehicle)
    throw new ApiError(
      400,
      "INVALID_VEHICLE",
      "An active vehicle owned by the driver is required.",
    );
};

const serializeApplication = (application) => ({
  id: application.id,
  driverId: application.driver?.id || application.driver,
  vehicleId: application.vehicle?.id || application.vehicle,
  licenceNumber: application.licenceNumber,
  licenceIssuedAt: application.licenceIssuedAt,
  driverLicenseFileId: application.driverLicenseFile,
  casierJudiciaireNumber: application.casierJudiciaireNumber,
  criminalRecordFileId: application.criminalRecordFile,
  status: application.status,
  requestedDocuments: application.requestedDocuments || [],
  reviewedBy: application.reviewedBy,
  reviewedAt: application.reviewedAt,
  decisionNote: application.decisionNote,
  submittedAt: application.createdAt,
  updatedAt: application.updatedAt,
});

const submitApplication = async (req, res) => {
  const existing = await DriverApplication.exists({ driver: req.user.id });
  if (existing)
    throw new ApiError(
      409,
      "APPLICATION_ALREADY_EXISTS",
      "This driver already has an application.",
    );
  const input = req.validated.body;
  await validateApplicationInput(req.user.id, input);
  const application = await DriverApplication.create({
    driver: req.user.id,
    vehicle: input.vehicleId,
    licenceNumber: input.licenceNumber,
    licenceIssuedAt: input.licenceIssuedAt,
    driverLicenseFile: input.driverLicenseFileId,
    casierJudiciaireNumber: input.casierJudiciaireNumber,
    criminalRecordFile: input.criminalRecordFileId,
  });
  res
    .status(201)
    .json({
      success: true,
      data: { application: serializeApplication(application) },
    });
};

const getMyApplication = async (req, res) => {
  const application = await DriverApplication.findOne({ driver: req.user.id });
  if (!application)
    throw new ApiError(
      404,
      "APPLICATION_NOT_FOUND",
      "No driver application was found.",
    );
  res.json({
    success: true,
    data: { application: serializeApplication(application) },
  });
};

const updateMyApplication = async (req, res) => {
  const application = await DriverApplication.findOne({ driver: req.user.id });
  if (!application)
    throw new ApiError(
      404,
      "APPLICATION_NOT_FOUND",
      "No driver application was found.",
    );
  if (application.status === "approved") {
    throw new ApiError(
      409,
      "APPLICATION_ALREADY_APPROVED",
      "An approved application cannot be resubmitted.",
    );
  }
  const input = req.validated.body;
  await validateApplicationInput(req.user.id, input);
  Object.assign(application, {
    vehicle: input.vehicleId,
    licenceNumber: input.licenceNumber,
    licenceIssuedAt: input.licenceIssuedAt,
    driverLicenseFile: input.driverLicenseFileId,
    casierJudiciaireNumber: input.casierJudiciaireNumber,
    criminalRecordFile: input.criminalRecordFileId,
    status: "pending",
    reviewedBy: undefined,
    reviewedAt: undefined,
    decisionNote: undefined,
    requestedDocuments: [],
  });
  await application.save();
  res.json({
    success: true,
    data: { application: serializeApplication(application) },
  });
};

module.exports = {
  getMyApplication,
  serializeApplication,
  submitApplication,
  updateMyApplication,
};
