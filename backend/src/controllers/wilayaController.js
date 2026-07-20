const { Wilaya } = require("../models/Wilaya");
const { ApiError } = require("../utils/ApiError");

const listWilayas = async (req, res) => {
  const filter = { isActive: true };
  if (req.query.search) {
    const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ nameFr: new RegExp(escaped, "i") }, { nameAr: new RegExp(escaped, "i") }];
  }
  const wilayas = await Wilaya.find(filter).sort({ code: 1 }).select("code nameAr nameFr center");
  res.json({ success: true, data: wilayas });
};

const getWilaya = async (req, res) => {
  const wilaya = await Wilaya.findOne({ code: req.params.code, isActive: true }).select(
    "code nameAr nameFr center",
  );
  if (!wilaya) throw new ApiError(404, "WILAYA_NOT_FOUND", "The wilaya was not found.");
  res.json({ success: true, data: { wilaya } });
};

module.exports = { getWilaya, listWilayas };
