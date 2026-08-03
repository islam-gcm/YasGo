const { z } = require("zod");

const driverAvailabilitySchema = z
  .object({
    isOnline: z.boolean(),
    location: z
      .object({
        type: z.literal("Point"),
        coordinates: z.tuple([
          z.number().min(-180).max(180),
          z.number().min(-90).max(90),
        ]),
      })
      .strict()
      .optional(),
  })
  .strict();

module.exports = { driverAvailabilitySchema };
