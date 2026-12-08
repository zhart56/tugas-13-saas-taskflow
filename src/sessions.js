'use strict';

/**
 * Session store (untuk demo). Token acak dipetakan ke identitas user;
 * kedaluwarsa dikendalikan SESSION_TTL_HOURS dari Config.
 */

const crypto = require('crypto');
const config = require('./config');
const logger = require('./logger');
const { getDb, save } = require('./store');

const createSession = (user, tenant) => {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const session = {
    userId: user.id,
    tenantId: tenant.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + config.sessionTtlHours * 3600 * 1000).toISOString(),
  };
  db.sessions[token] = session;
  save();
  return { token, session };
};

const getSession = (token) => {
  if (!token) return null;
  const session = getDb().sessions[token];
  if (!session) return null;
  if (Date.now() > Date.parse(session.expiresAt)) {
    destroySession(token);
    return null;
  }
  return session;
};

const destroySession = (token) => {
  const db = getDb();
  if (db.sessions[token]) {
    delete db.sessions[token];
    save();
  }
};

/** Hapus sesi kedaluwarsa — dipanggil periodik agar store tetap ramping. */
const pruneExpired = () => {
  const db = getDb();
  const now = Date.now();
  let removed = 0;
  for (const [token, s] of Object.entries(db.sessions)) {
    if (now > Date.parse(s.expiresAt)) {
      delete db.sessions[token];
      removed += 1;
    }
  }
  if (removed) save();
  return removed;
};

setInterval(() => {
  const removed = pruneExpired();
  if (removed) logger.debug('Sesi kedaluwarsa dibersihkan', { removed });
}, 30 * 60 * 1000).unref();

module.exports = { createSession, getSession, destroySession };
