const nodemailer = require("nodemailer");
const net = require("node:net");
const tls = require("node:tls");
const { ApiError } = require("../utils/ApiError");
const { getPrimaryClientOrigin } = require("../config/clientOrigins");

let transporter;

const getEmailProvider = () => {
  const configured = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  if (configured) return configured;
  if (process.env.BREVO_API_KEY) return "brevo";
  return process.env.RESEND_API_KEY ? "resend" : "smtp";
};

const getFromAddress = () => {
  const configured = (process.env.EMAIL_FROM || "").trim();
  if (configured && !/@yasgo\.test\b/i.test(configured)) return configured;
  // Never send production mail with the local placeholder domain. SMTP can
  // fall back to its authenticated mailbox; HTTP providers require an
  // explicitly verified sender domain.
  return getEmailProvider() === "smtp" ? process.env.SMTP_USER : "";
};

const getEmailTransportSummary = () => {
  const provider = getEmailProvider();
  if (provider === "smtp") {
    return {
      provider,
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE.toLowerCase() === "true"
        : Number(process.env.SMTP_PORT || 587) === 465,
      forceIpv4: process.env.SMTP_FORCE_IPV4?.toLowerCase() !== "false",
      from: getFromAddress(),
    };
  }
  if (provider === "resend") {
    return {
      provider,
      apiBaseUrl: process.env.RESEND_API_URL || "https://api.resend.com",
      resendApiConfigured: Boolean(process.env.RESEND_API_KEY),
      from: getFromAddress(),
    };
  }
  if (provider === "brevo") {
    return {
      provider,
      apiBaseUrl: process.env.BREVO_API_URL || "https://api.brevo.com/v3",
      brevoApiConfigured: Boolean(process.env.BREVO_API_KEY),
      from: getFromAddress(),
    };
  }
  return { provider, from: getFromAddress() };
};

const createIpv4Socket = (options, callback) => {
  const secure = Boolean(options.secure) || Number(options.port) === 465;
  const connectionTimeout = Number(options.connectionTimeout || 10_000);
  const socketOptions = {
    host: options.host,
    port: Number(options.port),
    family: 4,
  };
  if (secure) socketOptions.servername = options.tls?.servername || options.host;

  const socket = secure ? tls.connect(socketOptions) : net.connect(socketOptions);
  let settled = false;
  const event = secure ? "secureConnect" : "connect";
  const timeout = setTimeout(() => {
    const error = new Error("SMTP IPv4 connection timed out.");
    error.code = "ETIMEDOUT";
    settle(error);
  }, connectionTimeout);

  const settle = (error) => {
    if (settled) return;
    settled = true;
    clearTimeout(timeout);
    socket.removeListener("error", onError);
    socket.removeListener(event, onConnect);
    if (error) {
      socket.destroy();
      callback(error);
    } else {
      callback(null, { connection: socket, ...(secure ? { secured: true } : {}) });
    }
  };
  const onError = (error) => settle(error);
  const onConnect = () => settle();

  socket.once("error", onError);
  socket.once(event, onConnect);
};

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

  const forceIpv4 = process.env.SMTP_FORCE_IPV4?.toLowerCase() !== "false";
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    ...(forceIpv4 ? { getSocket: createIpv4Socket } : {}),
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

const sendViaResend = async ({ from, email, subject, text, html }) => {
  if (!process.env.RESEND_API_KEY || !from) {
    throw new ApiError(
      503,
      "EMAIL_NOT_CONFIGURED",
      "Resend email delivery is not configured.",
    );
  }

  const response = await withTimeout(
    fetch(`${(process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/+$/, "")}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        text,
        html,
      }),
    }),
    Number(process.env.EMAIL_DELIVERY_TIMEOUT_MS || 20000),
    "Resend delivery timed out.",
  );
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      responseBody.message || `Resend returned HTTP ${response.status}.`,
    );
    error.code = "RESEND_API_ERROR";
    error.command = "POST /emails";
    error.responseCode = response.status;
    throw error;
  }
  return responseBody;
};

const parseFromAddress = (from) => {
  const match = String(from).trim().match(/^(?:"?([^"<]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      ...(match[1]?.trim() ? { name: match[1].trim() } : {}),
      email: match[2].trim(),
    };
  }
  return { email: String(from).trim() };
};

const sendViaBrevo = async ({ from, email, subject, text, html }) => {
  if (!process.env.BREVO_API_KEY || !from) {
    throw new ApiError(
      503,
      "EMAIL_NOT_CONFIGURED",
      "Brevo email delivery is not configured.",
    );
  }

  const response = await withTimeout(
    fetch(`${(process.env.BREVO_API_URL || "https://api.brevo.com/v3").replace(/\/+$/, "")}/smtp/email`, {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: parseFromAddress(from),
        to: [{ email }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
    }),
    Number(process.env.EMAIL_DELIVERY_TIMEOUT_MS || 20000),
    "Brevo delivery timed out.",
  );
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      responseBody.message || `Brevo returned HTTP ${response.status}.`,
    );
    error.code = "BREVO_API_ERROR";
    error.command = "POST /smtp/email";
    error.responseCode = response.status;
    throw error;
  }
  return responseBody;
};

const sendPasswordResetEmail = async ({ email, fullName, resetToken }) => {
  const clientOrigin = getPrimaryClientOrigin();
  const resetUrl = `${clientOrigin}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const safeFullName = escapeHtml(fullName);
  const safeResetUrl = escapeHtml(resetUrl);
  const from = getFromAddress();
  const subject = "Reset your YasGo password";
  const text = `Hello ${fullName},\n\nReset your YasGo password using this link:\n${resetUrl}\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.`;
  const html = `<p>Hello ${safeFullName},</p><p>Use the link below to reset your YasGo password:</p><p><a href="${safeResetUrl}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request it, ignore this email.</p>`;

  if (getEmailProvider() === "resend") {
    await sendViaResend({ from, email, subject, text, html });
    return;
  }
  if (getEmailProvider() === "brevo") {
    await sendViaBrevo({ from, email, subject, text, html });
    return;
  }

  const sendMail = getTransporter().sendMail({
    from,
    to: email,
    subject,
    text,
    html,
  });

  await withTimeout(
    sendMail,
    Number(process.env.SMTP_DELIVERY_TIMEOUT_MS || 20000),
    "SMTP delivery timed out.",
  );
};

const verifyEmailTransport = async () => {
  const provider = getEmailProvider();
  if (provider === "resend") {
    if (!process.env.RESEND_API_KEY || !getFromAddress()) {
      throw new ApiError(
        503,
        "EMAIL_NOT_CONFIGURED",
        "Resend email delivery is not configured.",
      );
    }
    return;
  }
  if (provider === "brevo") {
    if (!process.env.BREVO_API_KEY || !getFromAddress()) {
      throw new ApiError(
        503,
        "EMAIL_NOT_CONFIGURED",
        "Brevo email delivery is not configured.",
      );
    }
    return;
  }
  return withTimeout(
    getTransporter().verify(),
    Number(process.env.SMTP_DELIVERY_TIMEOUT_MS || 20000),
    "SMTP verification timed out.",
  );
};

module.exports = {
  getEmailTransportSummary,
  sendPasswordResetEmail,
  verifyEmailTransport,
};
