const nodemailer = require("nodemailer");
const { ApiError } = require("../utils/ApiError");

let transporter;

const escapeHtml = (value) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character],
  );

const getTransporter = () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    throw new ApiError(
      503,
      "EMAIL_NOT_CONFIGURED",
      "Password-reset email delivery is not configured.",
    );
  }

  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  return transporter;
};

const sendPasswordResetEmail = async ({ email, fullName, resetToken }) => {
  const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
  const resetUrl = `${clientOrigin}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const safeFullName = escapeHtml(fullName);
  const safeResetUrl = escapeHtml(resetUrl);

  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || "YasGo <no-reply@yasgo.test>",
    to: email,
    subject: "Reset your YasGo password",
    text: `Hello ${fullName},\n\nReset your YasGo password using this link:\n${resetUrl}\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.`,
    html: `<p>Hello ${safeFullName},</p><p>Use the link below to reset your YasGo password:</p><p><a href="${safeResetUrl}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request it, ignore this email.</p>`,
  });
};

module.exports = { sendPasswordResetEmail };
