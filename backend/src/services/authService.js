const { FileAsset } = require("../models/FileAsset");
const { DriverApplication } = require("../models/DriverApplication");
const { User } = require("../models/User");
const { ApiError } = require("../utils/ApiError");
const { generateSecureToken, hashToken } = require("../utils/crypto");
const { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } = require("../utils/password");
const { serializeUser } = require("../utils/serializeUser");
const { sendPasswordResetEmail } = require("./emailService");
const {
  createRefreshSession,
  revokeAllUserSessions,
} = require("./refreshSessionService");

const normalizeEmail = (email) => email.trim().toLowerCase();

const serializeAccount = async (user) => {
  const application = user.role === "driver" ? await DriverApplication.findOne({ driver: user.id }) : null;
  return serializeUser(user, application?.status || "not_submitted");
};

const registerAccount = async (input) => {
  const email = normalizeEmail(input.email);
  const existingAccount = await User.findOne({
    $or: [{ email }, { phone: input.phone }],
  }).select("email phone");

  if (existingAccount) {
    const details = [];
    if (existingAccount.email === email) {
      details.push({ field: "email", message: "This email is already registered." });
    }
    if (existingAccount.phone === input.phone) {
      details.push({ field: "phone", message: "This mobile number is already registered." });
    }
    throw new ApiError(
      409,
      "ACCOUNT_ALREADY_EXISTS",
      "An account already uses these details.",
      details,
    );
  }

  const user = await User.create({
    fullName: input.fullName,
    email,
    phone: input.phone,
    passwordHash: await hashPassword(input.password),
    role: input.accountType,
  });

  return serializeAccount(user);
};

const loginAccount = async (input, context) => {
  const email = normalizeEmail(input.email);
  const user = await User.findOne({ email }).select("+passwordHash");
  const passwordMatches = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordMatches) {
    throw new ApiError(
      401,
      "INVALID_CREDENTIALS",
      "Email or password is incorrect.",
      [{ field: "password", message: "Email or password is incorrect." }],
    );
  }

  if (user.status !== "active") {
    throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "This account cannot start a session.");
  }

  const tokens = await createRefreshSession(user, context);
  return { account: await serializeAccount(user), ...tokens };
};

const getCurrentAccount = (user) => serializeAccount(user);

const updateCurrentAccount = async (user, input) => {
  if (input.fullName !== undefined) user.fullName = input.fullName;
  if (input.phone !== undefined) user.phone = input.phone;
  if (input.avatarFileId === null) {
    user.avatarFile = undefined;
  } else if (input.avatarFileId !== undefined) {
    const avatar = await FileAsset.exists({
      _id: input.avatarFileId,
      owner: user.id,
      purpose: "avatar",
      visibility: "public",
    });

    if (!avatar) {
      throw new ApiError(
        400,
        "INVALID_AVATAR_FILE",
        "The avatar file is unavailable or does not belong to this account.",
      );
    }
    user.avatarFile = input.avatarFileId;
  }

  await user.save();
  return serializeAccount(user);
};

const changeCurrentPassword = async (userId, input) => {
  const user = await User.findById(userId).select("+passwordHash");

  if (!user || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new ApiError(
      400,
      "CURRENT_PASSWORD_INCORRECT",
      "The current password is incorrect.",
      [{ field: "currentPassword", message: "The current password is incorrect." }],
    );
  }

  if (await verifyPassword(input.newPassword, user.passwordHash)) {
    throw new ApiError(
      400,
      "PASSWORD_UNCHANGED",
      "The new password must be different.",
      [{ field: "newPassword", message: "Choose a password you have not used here." }],
    );
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.passwordChangedAt = new Date();
  user.authVersion += 1;
  await user.save();
  await revokeAllUserSessions(user.id, "password_changed");
};

const requestPasswordReset = async (emailInput) => {
  const user = await User.findOne({ email: normalizeEmail(emailInput) });
  if (!user) {
    return;
  }

  const resetToken = generateSecureToken();
  const resetTokenHash = hashToken(resetToken);
  user.passwordResetTokenHash = resetTokenHash;
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  try {
    await sendPasswordResetEmail({
      email: user.email,
      fullName: user.fullName,
      resetToken,
    });
  } catch (error) {
    await User.updateOne(
      { _id: user.id, passwordResetTokenHash: resetTokenHash },
      { $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 } },
    );

    if (process.env.NODE_ENV !== "test") {
      console.error("Password-reset email delivery failed.", {
        message: error.message,
        code: error.code,
        command: error.command,
        responseCode: error.responseCode,
      });
    }
  }
};

const resetForgottenPassword = async (input) => {
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(input.token),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select("+passwordResetTokenHash +passwordResetExpiresAt");

  if (!user) {
    throw new ApiError(
      400,
      "INVALID_OR_EXPIRED_RESET_TOKEN",
      "The password-reset token is invalid or expired.",
    );
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.passwordChangedAt = new Date();
  user.authVersion += 1;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();
  await revokeAllUserSessions(user.id, "password_reset");
};

module.exports = {
  changeCurrentPassword,
  getCurrentAccount,
  loginAccount,
  registerAccount,
  requestPasswordReset,
  resetForgottenPassword,
  updateCurrentAccount,
};
