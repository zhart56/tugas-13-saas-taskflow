'use strict';

/**
 * Centralized configuration — Twelve-Factor App, factor III: Config.
 *
 * Semua konfigurasi dibaca dari environment variables (melalui file .env
 * saat development). Tidak ada kredensial atau parameter environment yang
 * ditulis langsung di kode. Kode yang sama dapat dipromosikan dari
 * development → staging → production hanya dengan mengganti environment.
 */

require('dotenv').config();
const path = require('path');

const env = (name, fallback = undefined) => {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
};

const toInt = (name, fallback) => {
  const raw = env(name);
  if (raw === undefined) return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) {
    throw new Error(`Konfigurasi ${name} harus berupa angka, bukan "${raw}"`);
  }
  return n;
};

const NODE_ENV = env('NODE_ENV', 'development');
const isProduction = NODE_ENV === 'production';

const config = {
  appName: env('APP_NAME', 'TaskFlow SaaS'),
  appVersion: env('APP_VERSION', '1.0.0'),
  environment: NODE_ENV,
  isProduction,

  host: env('HOST', '127.0.0.1'),
  port: toInt('PORT', 4000),

  // Secret untuk menandatangani sesi. WAJIB diganti di production.
  sessionSecret: env('SESSION_SECRET', 'dev-only-secret-change-me'),
  sessionTtlHours: toInt('SESSION_TTL_HOURS', 12),

  // Lokasi penyimpanan data tenant (JSON store). Bisa diarahkan ke volume persisten.
  dataDir: path.resolve(env('DATA_DIR', path.join(__dirname, '..', 'data'))),

  logLevel: env('LOG_LEVEL', isProduction ? 'info' : 'debug'),

  // Login rate limit (mitigasi brute force)
  loginRateLimitWindowMs: toInt('LOGIN_RATE_LIMIT_WINDOW_MS', 5 * 60 * 1000),
  loginRateLimitMax: toInt('LOGIN_RATE_LIMIT_MAX', 30),

  // Aktifkan seed data demo (3 tenant) saat database kosong.
  seedDemoData: env('SEED_DEMO_DATA', 'true') !== 'false',
};

// Fail-fast: jangan pernah jalan di production dengan secret bawaan.
if (config.isProduction && config.sessionSecret === 'dev-only-secret-change-me') {
  throw new Error(
    'SESSION_SECRET belum di-set. Di production, secret wajib diset lewat environment variable.'
  );
}

module.exports = Object.freeze(config);
