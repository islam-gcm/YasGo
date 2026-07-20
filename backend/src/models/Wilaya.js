const mongoose = require("mongoose");
const { geoPointSchema } = require("./sharedSchemas");

const wilayaSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    nameAr: { type: String, required: true, trim: true },
    nameFr: { type: String, required: true, trim: true },
    center: { type: geoPointSchema, required: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, versionKey: false },
);

wilayaSchema.index({ center: "2dsphere" });

const Wilaya = mongoose.model("Wilaya", wilayaSchema);
module.exports = { Wilaya };
