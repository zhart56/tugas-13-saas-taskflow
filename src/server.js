'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');

const config = require('./config');
const logger = require('./logger');
const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const workspaceRoutes = require('./routes/workspace');

const app = express();

app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(express.json({ limit: '256kb' }));

// Request log ringan (event stream ke stdout)
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    logger.debug('request', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Number(process.hrtime.bigint() - start) / 1e6,
    });
  });
  next();
});

app.use('/api', authRoutes);
app.use('/api', taskRoutes.router);
app.use('/api', workspaceRoutes);

app.use(express.static(path.join(__dirname, '..', 'public')));

// SPA fallback — selain /api dikembalikan ke index.html
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.use((req, res) => {
  res.status(404).json({ error: 'not_found', message: 'Resource tidak ditemukan.' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'internal_error', message: 'Terjadi kesalahan internal.' });
});

const server = app.listen(config.port, config.host, () => {
  logger.info('TaskFlow berjalan', {
    url: `http://${config.host}:${config.port}`,
    env: config.environment,
    port: config.port,
  });
});

const shutdown = (signal) => {
  logger.info('Menerima sinyal shutdown', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = app;
