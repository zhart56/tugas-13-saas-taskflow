'use strict';

/**
 * Logger sederhana — Twelve-Factor App, factor XI: Logs.
 *
 * Log diperlakukan sebagai aliran event (event stream) dan ditulis ke
 * stdout sebagai baris JSON. Platform/infrastruktur (journald, Docker,
 * CloudWatch, dsb.) yang bertugas mengumpulkan dan mengindeks — aplikasi
 * tidak mengelola file log-nya sendiri.
 */

const config = require('./config');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.info;

function write(level, message, meta) {
  if (LEVELS[level] < threshold) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    app: config.appName,
    env: config.environment,
    msg: message,
    ...(meta && typeof meta === 'object' ? meta : {}),
  };
  process.stdout.write(JSON.stringify(entry) + '\n');
}

module.exports = {
  debug: (msg, meta) => write('debug', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
};
