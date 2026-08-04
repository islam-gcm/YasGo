const nodemailer = require("nodemailer");
const { ApiError } = require("../utils/ApiError");
const { getPrimaryClientOrigin } = require("../config/clientOrigins");

let transporter;

const getFromAddress = () => {
  const configured = (process.env.EMAIL_FROM || "").trim();
  // Never send production mail with the local placeholder domain. Gmail and
  // most hosted SMTP providers reject a sender that is not owned by the login.
  if (configured && !/@yasgo\.test\b/i.test(configured)) return configured;
  return process.env.SMTP_USER;
};

const getEmailTransportSummary = () => ({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.toLowerCase() === "true"
    : Number(process.env.SMTP_PORT || 587) === 465,
  from: getFromAddress(),
});

const withTimeout = async (promise, milliseconds, message) => {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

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

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.toLowerCase() === "true"
    : port === 465;

  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    // Prevent a broken SMTP route from leaving password recovery pending forever.
    connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT_MS || 10000),
    greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS || 10000),
    socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 15000),
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  return transporter;
};

const sendPasswordResetEmail = async ({ email, fullName, resetToken }) => {
  const clientOrigin = getPrimaryClientOrigin();
  const resetUrl = `${clientOrigin}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const safeFullName = escapeHtml(fullName);
  const safeResetUrl = escapeHtml(resetUrl);

  const sendMail = getTransporter().sendMail({
    from: getFromAddress(),
    to: email,
    subject: "Reset your YasGo password",
    text: `Hello ${fullName},\n\nReset your YasGo password using this link:\n${resetUrl}\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.`,
    html: `<p>Hello ${safeFullName},</p><p>Use the link below to reset your YasGo password:</p><p><a href="${safeResetUrl}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request it, ignore this email.</p>`,
  });

  await withTimeout(
    sendMail,
    Number(process.env.SMTP_DELIVERY_TIMEOUT_MS || 20000),
    "SMTP delivery timed out.",
  );
};

const verifyEmailTransport = async () =>
  withTimeout(
    getTransporter().verify(),
    Number(process.env.SMTP_DELIVERY_TIMEOUT_MS || 20000),
    "SMTP verification timed out.",
  );

module.exports = {
  getEmailTransportSummary,
  sendPasswordResetEmail,
  verifyEmailTransport,
};
