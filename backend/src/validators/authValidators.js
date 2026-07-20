const { z } = require("zod");

const fullName = z.string().trim().min(2).max(100);
const email = z.string().trim().email().max(254);
const algerianMobile = z
  .string()
  .trim()
  .regex(/^\+213[5-7]\d{8}$/, "Use an Algerian mobile number in +213 format.");
const password = z.string().min(8).max(72);
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier.");

const registerSchema = z
  .object({
    fullName,
    email,
    phone: algerianMobile,
    password,
    accountType: z.enum(["user", "driver"]),
  })
  .strict();

const loginSchema = z
  .object({
    email,
    password: z.string().min(1).max(72),
  })
  .strict();

const updateAccountSchema = z
  .object({
    fullName: fullName.optional(),
    phone: algerianMobile.optional(),
    avatarFileId: objectId.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "At least one editable field is required.");

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: password,
  })
  .strict();

const forgotPasswordSchema = z.object({ email }).strict();

const resetPasswordSchema = z
  .object({
    token: z.string().min(32).max(256),
    newPassword: password,
  })
  .strict();

module.exports = {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateAccountSchema,
};
