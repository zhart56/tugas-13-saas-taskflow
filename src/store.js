'use strict';

/**
 * Persistensi sederhana berbasis file JSON (backend /data/db.json).
 *
 * Untuk keperluan tugas ini store file JSON sudah memenuhi kebutuhan:
 * API tetap stateless dari sudut pandang proses — state ada di luar proses
 * (file data) sehingga proses dapat di-restart/di-scale tanpa kehilangan data.
 * Pada production nyata, store ini diganti PostgreSQL dsb. lewat konfigurasi.
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');
const logger = require('./logger');
const { buildSeed } = require('./seed-data');

const DB_FILE = path.join(config.dataDir, 'db.json');

let db = null;

function load() {
  if (db) return db;

  fs.mkdirSync(config.dataDir, { recursive: true });

  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      logger.info('Database dimuat', { file: DB_FILE, tasks: db.tasks.length });
      return db;
    } catch (err) {
      logger.error('Gagal membaca db.json, membuat database baru', { error: err.message });
    }
  }

  if (!config.seedDemoData) {
    db = { tenants: [], users: [], projects: [], tasks: [], activity: [], sessions: [] };
  } else {
    db = buildSeed();
    logger.info('Seed data demo dibuat', {
      tenants: db.tenants.length,
      users: db.users.length,
      tasks: db.tasks.length,
    });
  }
  save();
  return db;
}

function save() {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function nextId(prefix) {
  const seq = db.nextSeq ? ++db.nextSeq : (db.nextSeq = 1);
  return `${prefix}-x${String(seq).padStart(5, '0')}`;
}

module.exports = { load, save, nextId };
