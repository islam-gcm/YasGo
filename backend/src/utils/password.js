const bcrypt = require("bcryptjs");

const bcryptRounds = Number(process.env.BCRYPT_ROUNDS || 12);

const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  "yasgo-invalid-password",
  bcryptRounds,
);

const hashPassword = (password) => bcrypt.hash(password, bcryptRounds);

const verifyPassword = (password, passwordHash) => bcrypt.compare(password, passwordHash);

module.exports = { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword };
