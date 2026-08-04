const { z } = require("zod");

const fullName = z
  .string()
  .trim()
  .min(2, "Enter at least 2 characters.")
  .max(100, "Name must not exceed 100 characters.");
const email = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254, "Email address is too long.");
const algerianMobile = z
  .string()
  .trim()
  .regex(/^\+213[5-7]\d{8}$/, "Use an Algerian mobile number in +213 format.");
const password = z
  .string()
  .min(8, "Password must contain at least 8 characters.")
  .max(72, "Password must not exceed 72 characters.");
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
    password: z
      .string()
      .min(1, "Enter your password.")
      .max(72, "Password must not exceed 72 characters."),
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
    currentPassword: z
      .string()
      .min(1, "Enter your current password.")
      .max(72, "Password must not exceed 72 characters."),
    newPassword: password,
  })
  .strict();

const forgotPasswordSchema = z.object({ email }).strict();

const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .min(32, "The password-reset link is incomplete.")
      .max(256, "The password-reset link is invalid."),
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
