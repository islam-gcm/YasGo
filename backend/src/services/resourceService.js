const { FileAsset } = require("../models/FileAsset");
const { Wilaya } = require("../models/Wilaya");
const { ApiError } = require("../utils/ApiError");

const findWilaya = async (code) => {
  const wilaya = await Wilaya.findOne({ code, isActive: true });
  if (!wilaya) throw new ApiError(400, "INVALID_WILAYA", `Wilaya code ${code} is invalid.`);
  return wilaya;
};

const findOwnedFile = async (ownerId, fileId, purpose) => {
  const file = await FileAsset.findOne({ _id: fileId, owner: ownerId, purpose });
  if (!file) {
    throw new ApiError(400, "INVALID_FILE", `A valid ${purpose} file owned by this account is required.`);
  }
  return file;
};

const buildStop = async (input) => {
  const wilaya = await findWilaya(input.wilayaCode);
  return { wilaya: wilaya.id, address: input.address, location: input.location };
};

const buildTripArea = async (input) => {
  const wilaya = await findWilaya(input.wilayaCode);
  return {
    wilaya: wilaya.id,
    address: wilaya.nameFr,
    location: {
      type: "Point",
      coordinates: [...wilaya.center.coordinates],
    },
  };
};

module.exports = { buildStop, buildTripArea, findOwnedFile, findWilaya };
