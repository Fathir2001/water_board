const bcrypt = require("bcryptjs");

const { getDatabase } = require("../db/database");
const { assertRequired, normalizeText } = require("../utils/validators");

function login(payload = {}) {
  const username = normalizeText(payload.username);
  const password = normalizeText(payload.password);

  assertRequired(username, "Username");
  assertRequired(password, "Password");

  const db = getDatabase();
  const admin = db
    .prepare("SELECT id, username, password_hash FROM admins WHERE username = ?")
    .get(username);

  if (!admin) {
    throw new Error("Invalid username or password.");
  }

  const isMatch = bcrypt.compareSync(password, admin.password_hash);
  if (!isMatch) {
    throw new Error("Invalid username or password.");
  }

  return {
    id: admin.id,
    username: admin.username
  };
}

function changePassword(payload = {}) {
  const adminId = Number(payload.adminId);
  const currentPassword = normalizeText(payload.currentPassword);
  const newPassword = normalizeText(payload.newPassword);

  if (!Number.isInteger(adminId) || adminId <= 0) {
    throw new Error("Invalid admin account.");
  }

  assertRequired(currentPassword, "Current password");
  assertRequired(newPassword, "New password");

  if (newPassword.length < 6) {
    throw new Error("New password must be at least 6 characters long.");
  }

  const db = getDatabase();
  const admin = db
    .prepare("SELECT id, password_hash FROM admins WHERE id = ?")
    .get(adminId);

  if (!admin) {
    throw new Error("Admin account was not found.");
  }

  const isCurrentValid = bcrypt.compareSync(currentPassword, admin.password_hash);
  if (!isCurrentValid) {
    throw new Error("Current password is incorrect.");
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE admins SET password_hash = ? WHERE id = ?").run(newHash, adminId);

  return { changed: true };
}

module.exports = {
  login,
  changePassword
};
