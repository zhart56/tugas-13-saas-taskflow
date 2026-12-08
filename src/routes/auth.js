'use strict';

const express = require('express');
const store = require('../store');
const logger = require('../logger');
const config = require('../config');
const { verifyPassword } = require('../passwords');
const { createSession, destroySession, requireAuth } = require('../middleware/auth');

const router = express.Router();
const db = store.load();

/* Rate limiter login sederhana (in-memory) untuk mitigasi brute force. */
const buckets = new Map();
function loginRateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const bucket = buckets.get(key) || { count: 0, resetAt: now + config.loginRateLimitWindowMs };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + config.loginRateLimitWindowMs;
  }
  bucket.count += 1;
  buckets.set(key, bucket);
  if (bucket.count > config.loginRateLimitMax) {
    logger.warn('Login rate limit tercapai', { ip: req.ip });
    return res.status(429).json({ error: 'rate_limited', message: 'Terlalu banyak percobaan. Coba lagi nanti.' });
  }
  next();
}

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const publicTenant = (t) => ({ id: t.id, slug: t.slug, name: t.name, plan: t.plan });

router.post('/auth/login', loginRateLimit, (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'bad_request', message: 'Email dan password wajib diisi.' });
  }
  const user = db.users.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash)) {
    logger.warn('Login gagal', { email });
    return res.status(401).json({ error: 'invalid_credentials', message: 'Email atau password salah.' });
  }
  const tenant = db.tenants.find((t) => t.id === user.tenantId);
  const session = createSession(user);
  logger.info('Login berhasil', { tenant: tenant.slug, user: user.email });
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: publicUser(user),
    tenant: publicTenant(tenant),
  });
});

router.post('/auth/logout', requireAuth, (req, res) => {
  destroySession(req.auth.token);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.auth.user), tenant: publicTenant(req.auth.tenant) });
});

module.exports = router;
