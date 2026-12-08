'use strict';

const crypto = require('crypto');
const store = require('../store');
const config = require('../config');

const db = store.load();

function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000).toISOString();
  db.sessions.push({ token, userId: user.id, tenantId: user.tenantId, expiresAt, createdAt: new Date().toISOString() });
  store.save();
  return { token, expiresAt };
}

function destroySession(token) {
  const idx = db.sessions.findIndex((s) => s.token === token);
  if (idx !== -1) {
    db.sessions.splice(idx, 1);
    store.save();
  }
}

function resolveSession(req) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  const session = db.sessions.find((s) => s.token === token);
  if (!session) return null;
  if (new Date(session.expiresAt) < new Date()) {
    destroySession(token);
    return null;
  }
  return session;
}

function requireAuth(req, res, next) {
  const session = resolveSession(req);
  if (!session) {
    return res.status(401).json({ error: 'unauthorized', message: 'Sesi tidak valid atau sudah berakhir.' });
  }
  const user = db.users.find((u) => u.id === session.userId);
  const tenant = db.tenants.find((t) => t.id === session.tenantId);
  if (!user || !tenant) {
    return res.status(401).json({ error: 'unauthorized', message: 'Akun tidak ditemukan.' });
  }
  req.auth = { token: session.token, user, tenant };
  next();
}

module.exports = { createSession, destroySession, requireAuth, db };
