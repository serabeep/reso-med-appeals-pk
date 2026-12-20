require('dotenv').config();
const path = require('path');
const express = require('express');
const { getPool, ensureSchema } = require('./config/db');
const { createApiRouter } = require('./routes/api');

function createApp(options = {}) {
  const app = express();
  const getDbPool = options.getDbPool || getPool;
  const ensureDbReady =
    options.ensureDbReady !== undefined ? options.ensureDbReady : ensureSchema;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const publicDir = path.join(__dirname, 'public');
  app.use(express.static(publicDir));

  app.use('/api', createApiRouter({ getDbPool, ensureDbReady }));

  app.get('/', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get('/register', (_req, res) => {
    res.sendFile(path.join(publicDir, 'register.html'));
  });

  app.get('/cabinet', (_req, res) => {
    res.sendFile(path.join(publicDir, 'cabinet.html'));
  });

  app.get('/admin', (_req, res) => {
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  app.use((err, _req, res, _next) => {
    console.error('Необработанная ошибка:', err);
    res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Внутренняя ошибка сервера'
    });
  });

  return app;
}

const app = createApp();
app.createApp = createApp;

module.exports = app;
