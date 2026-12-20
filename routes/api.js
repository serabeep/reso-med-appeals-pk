const express = require('express');
const path = require('path');
const multer = require('multer');
const {
  CLIENT_COOKIE_NAME,
  ADMIN_COOKIE_NAME,
  ALLOWED_APPEAL_STATUSES,
  hashPassword,
  verifyPassword,
  setSessionCookie,
  clearSessionCookie,
  getClientSession,
  getAdminSession
} = require('../utils/auth');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.docx']);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 МБ
const MAX_FILES_COUNT = 5;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_COUNT
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error(
        `Недопустимый формат файла "${file.originalname}". Разрешены: PDF, JPG, PNG, DOCX.`
      );
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  }
});


function normalizePolicy(value) {
  return String(value || '').replace(/\D/g, '');
}


function isValidPolicy(digits) {
  return /^\d{16}$/.test(digits);
}


function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}


function parseBooleanFlag(value) {
  return value === true || value === 'true' || value === '1' || value === 1 || value === 'on';
}


function safeParseArray(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}


function parseRequirements(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      return safeParseArray(trimmed)
        .map((item) => String(item).trim())
        .filter(Boolean);
    }
    return [trimmed];
  }
  return [];
}

function mapClientRow(row) {
  return {
    id: row.id,
    lastName: row.last_name,
    firstName: row.first_name,
    middleName: row.middle_name || '',
    birthDate: row.birth_date || null,
    phone: row.phone || '',
    email: row.email || '',
    omsPolicy: row.oms_policy,
    region: row.region || '',
    registrationAddress: row.registration_address || '',
    createdAt: row.created_at || null
  };
}

function mapAppealRow(row) {
  return {
    id: row.id,
    appealNumber: row.appeal_number,
    clientId: row.client_id,
    lastName: row.last_name || '',
    firstName: row.first_name || '',
    middleName: row.middle_name || '',
    phone: row.phone || '',
    email: row.email || '',
    omsPolicy: row.oms_policy,
    region: row.region || '',
    registrationAddress: row.registration_address || '',
    medicalOrg: row.medical_org || '',
    doctorName: row.doctor_name || '',
    eventDate: row.event_date || null,
    careType: row.care_type || '',
    category: row.category || '',
    description: row.description || '',
    requirements: safeParseArray(row.requirements),
    attachments: safeParseArray(row.attachments),
    responseMethod: row.response_method || '',
    status: row.status || 'Зарегистрировано',
    adminComment: row.admin_comment || '',
    reviewedBy: row.reviewed_by || '',
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || row.created_at || null
  };
}

function buildAppealStats(rows) {
  const stats = {
    total: rows.length,
    registered: 0,
    inProgress: 0,
    review: 0,
    needsInfo: 0,
    resolved: 0,
    rejected: 0
  };
  for (const row of rows) {
    switch (row.status) {
      case 'Зарегистрировано':
        stats.registered += 1;
        break;
      case 'В работе':
        stats.inProgress += 1;
        break;
      case 'На экспертизе':
        stats.review += 1;
        break;
      case 'Требует уточнения':
        stats.needsInfo += 1;
        break;
      case 'Рассмотрено':
        stats.resolved += 1;
        break;
      case 'Отклонено':
        stats.rejected += 1;
        break;
      default:
        break;
    }
  }
  return stats;
}

function generateAppealNumber() {
  const year = new Date().getFullYear();
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  return `PK-${year}-${suffix}`;
}


function handleUpload(req, res, next) {
  upload.array('attachments', MAX_FILES_COUNT)(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Размер каждого файла не должен превышать 10 МБ.'
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          success: false,
          message: `Можно прикрепить не более ${MAX_FILES_COUNT} файлов.`
        });
      }
      return res.status(400).json({
        success: false,
        message: `Ошибка загрузки файла: ${err.message}`
      });
    }

    return res.status(err.status || 400).json({
      success: false,
      message: err.message || 'Ошибка при обработке прикреплённых файлов.'
    });
  });
}

/**
 * Создаёт роутер API с внедрённым провайдером пула БД.
 */
function createApiRouter({ getDbPool, ensureDbReady }) {
  const router = express.Router();

  // Middleware: гарантирует готовность подключения и таблиц БД перед запросом
  router.use(async (_req, res, next) => {
    try {
      const pool = getDbPool();
      if (ensureDbReady) {
        await ensureDbReady(pool);
      }
      res.locals.pool = pool;
      return next();
    } catch (error) {
      console.error('Ошибка подключения к БД:', error.message);
      return res.status(500).json({
        success: false,
        message: 'Не удалось подключиться к базе данных. Проверьте настройки .env и доступность MySQL.'
      });
    }
  });

  /**
   * GET /api/health — проверка состояния сервера и подключения к БД.
   */
  router.get('/health', async (_req, res) => {
    try {
      await res.locals.pool.query('SELECT 1 AS ok');
      return res.json({ ok: true, database: 'connected' });
    } catch (error) {
      return res.status(500).json({ ok: false, error: error.message });
    }
  });

  /**
   * GET /api/clients/check?policy=... — проверка наличия клиента в таблице registered_clients.
   */
  router.get('/clients/check', async (req, res) => {
    try {
      const policy = normalizePolicy(req.query.policy);
      if (!isValidPolicy(policy)) {
        return res.status(400).json({
          success: false,
          registered: false,
          message: 'Номер полиса ОМС должен содержать ровно 16 цифр.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT id, last_name, first_name, middle_name, oms_policy, region, registration_address
         FROM registered_clients
         WHERE oms_policy = ?
         LIMIT 1`,
        [policy]
      );

      if (rows.length === 0) {
        return res.json({
          success: true,
          registered: false,
          message:
            'Вы не зарегистрированы в нашей страховой компании «РЕСО-мед». Для подачи жалобы необходимо зарегистрироваться.'
        });
      }

      const client = rows[0];
      return res.json({
        success: true,
        registered: true,
        message: 'Полис ОМС подтверждён в базе застрахованных граждан «РЕСО-мед».',
        client: {
          id: client.id,
          lastName: client.last_name,
          firstName: client.first_name,
          middleName: client.middle_name || '',
          omsPolicy: client.oms_policy,
          region: client.region || '',
          registrationAddress: client.registration_address || ''
        }
      });
    } catch (error) {
      console.error('Ошибка проверки полиса ОМС:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при проверке полиса ОМС.'
      });
    }
  });

  /**
   * POST /api/clients/register — регистрация нового клиента в таблице registered_clients.
   */
  router.post('/clients/register', async (req, res) => {
    try {
      const {
        lastName,
        firstName,
        middleName,
        birthDate,
        phone,
        email,
        omsPolicy,
        region,
        registrationAddress,
        password,
        consentPersonalData
      } = req.body || {};

      const cleanLastName = String(lastName || '').trim();
      const cleanFirstName = String(firstName || '').trim();
      const cleanMiddleName = String(middleName || '').trim() || null;
      const cleanBirthDate = String(birthDate || '').trim() || null;
      const cleanPhone = String(phone || '').trim();
      const cleanEmail = String(email || '').trim();
      const cleanPolicy = normalizePolicy(omsPolicy);
      const cleanRegion = String(region || '').trim();
      const cleanAddress = String(registrationAddress || '').trim() || null;
      const rawPassword = typeof password === 'string' ? password.trim() : '';

      if (!cleanLastName || !cleanFirstName || !cleanPhone || !cleanEmail || !cleanRegion) {
        return res.status(400).json({
          success: false,
          message: 'Заполните все обязательные поля: Фамилия, Имя, Телефон, E-mail, Полис ОМС и Субъект РФ.'
        });
      }

      if (!isValidEmail(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Укажите корректный адрес электронной почты.'
        });
      }

      if (!isValidPolicy(cleanPolicy)) {
        return res.status(400).json({
          success: false,
          message: 'Номер полиса ОМС должен состоять ровно из 16 цифр.'
        });
      }

      if (rawPassword && rawPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Пароль для личного кабинета должен содержать не менее 6 символов.'
        });
      }

      if (!parseBooleanFlag(consentPersonalData)) {
        return res.status(400).json({
          success: false,
          message: 'Необходимо дать согласие на обработку персональных данных по 152-ФЗ.'
        });
      }

      const [existing] = await res.locals.pool.query(
        'SELECT id FROM registered_clients WHERE oms_policy = ? LIMIT 1',
        [cleanPolicy]
      );

      if (existing.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Клиент с таким номером полиса ОМС уже зарегистрирован в системе.'
        });
      }

      const passwordHash = rawPassword ? hashPassword(rawPassword) : null;

      const [result] = await res.locals.pool.query(
        `INSERT INTO registered_clients
          (last_name, first_name, middle_name, birth_date, phone, email, oms_policy, region, registration_address, password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cleanLastName,
          cleanFirstName,
          cleanMiddleName,
          cleanBirthDate,
          cleanPhone,
          cleanEmail,
          cleanPolicy,
          cleanRegion,
          cleanAddress,
          passwordHash
        ]
      );

      if (passwordHash) {
        setSessionCookie(res, req, CLIENT_COOKIE_NAME, {
          type: 'client',
          clientId: result.insertId,
          omsPolicy: cleanPolicy
        });
      }

      return res.status(201).json({
        success: true,
        message: 'Вы успешно зарегистрированы в страховой компании «РЕСО-мед».',
        client: {
          id: result.insertId,
          lastName: cleanLastName,
          firstName: cleanFirstName,
          middleName: cleanMiddleName || '',
          phone: cleanPhone,
          email: cleanEmail,
          omsPolicy: cleanPolicy,
          region: cleanRegion,
          registrationAddress: cleanAddress || ''
        }
      });
    } catch (error) {
      console.error('Ошибка регистрации клиента:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при регистрации клиента.'
      });
    }
  });

  router.get('/auth/client/me', async (req, res) => {
    try {
      const session = getClientSession(req);
      if (!session) {
        return res.json({ success: true, authenticated: false, client: null });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT id, last_name, first_name, middle_name, birth_date, phone, email, oms_policy, region, registration_address, created_at
         FROM registered_clients
         WHERE id = ?
         LIMIT 1`,
        [session.clientId]
      );

      if (rows.length === 0) {
        clearSessionCookie(res, req, CLIENT_COOKIE_NAME);
        return res.json({ success: true, authenticated: false, client: null });
      }

      return res.json({
        success: true,
        authenticated: true,
        client: mapClientRow(rows[0])
      });
    } catch (error) {
      console.error('Ошибка проверки сессии клиента:', error);
      return res.status(500).json({
        success: false,
        message: 'Ошибка сервера при проверке сессии клиента.'
      });
    }
  });

  /**
   * POST /api/auth/client/login — вход клиента в личный кабинет по полису ОМС и паролю.
   */
  router.post('/auth/client/login', async (req, res) => {
    try {
      const { omsPolicy, password } = req.body || {};
      const cleanPolicy = normalizePolicy(omsPolicy);
      const rawPassword = String(password || '');

      if (!isValidPolicy(cleanPolicy) || !rawPassword) {
        return res.status(400).json({
          success: false,
          message: 'Укажите 16-значный номер полиса ОМС и пароль.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT id, last_name, first_name, middle_name, birth_date, phone, email, oms_policy, region, registration_address, password_hash, created_at
         FROM registered_clients
         WHERE oms_policy = ?
         LIMIT 1`,
        [cleanPolicy]
      );

      if (rows.length === 0) {
        return res.status(401).json({
          success: false,
          message: 'Неверный номер полиса ОМС или пароль.'
        });
      }

      const client = rows[0];
      if (!client.password_hash) {
        return res.status(403).json({
          success: false,
          needsActivation: true,
          message:
            'Для данного полиса ОМС ещё не задан пароль личного кабинета. Перейдите во вкладку «Активация доступа».'
        });
      }

      if (!verifyPassword(rawPassword, client.password_hash)) {
        return res.status(401).json({
          success: false,
          message: 'Неверный номер полиса ОМС или пароль.'
        });
      }

      setSessionCookie(res, req, CLIENT_COOKIE_NAME, {
        type: 'client',
        clientId: client.id,
        omsPolicy: client.oms_policy
      });

      return res.json({
        success: true,
        message: 'Вы вошли в личный кабинет.',
        client: mapClientRow(client)
      });
    } catch (error) {
      console.error('Ошибка входа клиента:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при входе в личный кабинет.'
      });
    }
  });

  /**
   * POST /api/auth/client/activate — установка пароля для ранее зарегистрированного клиента без пароля.
   */
  router.post('/auth/client/activate', async (req, res) => {
    try {
      const { omsPolicy, lastName, email, password } = req.body || {};
      const cleanPolicy = normalizePolicy(omsPolicy);
      const cleanLastName = String(lastName || '').trim().toLowerCase();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const rawPassword = String(password || '').trim();

      if (!isValidPolicy(cleanPolicy) || !cleanLastName || !isValidEmail(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Укажите полис ОМС (16 цифр), фамилию и e-mail, указанные при регистрации.'
        });
      }

      if (rawPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Новый пароль должен содержать не менее 6 символов.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT id, last_name, first_name, middle_name, birth_date, phone, email, oms_policy, region, registration_address, password_hash, created_at
         FROM registered_clients
         WHERE oms_policy = ?
         LIMIT 1`,
        [cleanPolicy]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Клиент с указанным полисом ОМС не найден.'
        });
      }

      const client = rows[0];
      if (client.password_hash) {
        return res.status(409).json({
          success: false,
          message: 'Пароль для данного полиса ОМС уже установлен. Выполните обычный вход.'
        });
      }

      const matchesName = String(client.last_name || '').trim().toLowerCase() === cleanLastName;
      const matchesEmail = String(client.email || '').trim().toLowerCase() === cleanEmail;
      if (!matchesName || !matchesEmail) {
        return res.status(403).json({
          success: false,
          message: 'Фамилия или e-mail не совпадают с данными клиента в базе.'
        });
      }

      const newHash = hashPassword(rawPassword);
      await res.locals.pool.query(
        'UPDATE registered_clients SET password_hash = ? WHERE id = ?',
        [newHash, client.id]
      );

      setSessionCookie(res, req, CLIENT_COOKIE_NAME, {
        type: 'client',
        clientId: client.id,
        omsPolicy: client.oms_policy
      });

      return res.json({
        success: true,
        message: 'Пароль установлен. Вход в личный кабинет выполнен.',
        client: mapClientRow(client)
      });
    } catch (error) {
      console.error('Ошибка активации доступа клиента:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при активации личного кабинета.'
      });
    }
  });

  /**
   * POST /api/auth/client/logout — выход из личного кабинета клиента.
   */
  router.post('/auth/client/logout', (req, res) => {
    clearSessionCookie(res, req, CLIENT_COOKIE_NAME);
    return res.json({ success: true, message: 'Вы вышли из личного кабинета.' });
  });

  /**
   * GET /api/cabinet/appeals — список жалоб только текущего авторизованного клиента.
   */
  router.get('/cabinet/appeals', async (req, res) => {
    try {
      const session = getClientSession(req);
      if (!session) {
        return res.status(401).json({
          success: false,
          message: 'Требуется вход в личный кабинет клиента.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT id, appeal_number, client_id, last_name, first_name, middle_name,
                phone, email, oms_policy, region, registration_address,
                medical_org, doctor_name, event_date, care_type, category,
                description, requirements, attachments, response_method,
                status, admin_comment, reviewed_by, reviewed_at, created_at, updated_at
         FROM client_appeals
         WHERE client_id = ?
         ORDER BY created_at DESC, id DESC`,
        [session.clientId]
      );

      const statusFilter = String(req.query.status || '').trim();
      const queryText = String(req.query.q || '').trim().toLowerCase();

      let filtered = rows;
      if (statusFilter && statusFilter !== 'all') {
        filtered = filtered.filter((r) => r.status === statusFilter);
      }
      if (queryText) {
        filtered = filtered.filter(
          (r) =>
            String(r.appeal_number || '').toLowerCase().includes(queryText) ||
            String(r.medical_org || '').toLowerCase().includes(queryText) ||
            String(r.category || '').toLowerCase().includes(queryText)
        );
      }

      return res.json({
        success: true,
        stats: buildAppealStats(rows),
        appeals: filtered.map(mapAppealRow)
      });
    } catch (error) {
      console.error('Ошибка загрузки обращений клиента:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при получении ваших обращений.'
      });
    }
  });

  /**
   * GET /api/auth/admin/me — проверка текущей сессии администратора.
   */
  router.get('/auth/admin/me', (req, res) => {
    const session = getAdminSession(req);
    if (!session) {
      return res.json({ success: true, authenticated: false, admin: null });
    }
    return res.json({
      success: true,
      authenticated: true,
      admin: {
        id: session.adminId,
        login: session.login,
        fullName: session.fullName,
        role: session.role
      }
    });
  });

  /**
   * POST /api/auth/admin/login — авторизация администратора (сотрудника).
   */
  router.post('/auth/admin/login', async (req, res) => {
    try {
      const { login, password } = req.body || {};
      const cleanLogin = String(login || '').trim();
      const rawPassword = String(password || '');

      if (!cleanLogin || !rawPassword) {
        return res.status(400).json({
          success: false,
          message: 'Укажите логин и пароль администратора.'
        });
      }

      const [rows] = await res.locals.pool.query(
        'SELECT id, login, password_hash, full_name, role FROM staff_admins WHERE login = ? LIMIT 1',
        [cleanLogin]
      );

      if (rows.length === 0 || !verifyPassword(rawPassword, rows[0].password_hash)) {
        return res.status(401).json({
          success: false,
          message: 'Неверный логин или пароль администратора.'
        });
      }

      const admin = rows[0];
      setSessionCookie(res, req, ADMIN_COOKIE_NAME, {
        type: 'admin',
        adminId: admin.id,
        login: admin.login,
        fullName: admin.full_name,
        role: admin.role
      });

      return res.json({
        success: true,
        message: 'Вход администратора выполнен успешно.',
        admin: {
          id: admin.id,
          login: admin.login,
          fullName: admin.full_name,
          role: admin.role
        }
      });
    } catch (error) {
      console.error('Ошибка входа администратора:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при авторизации администратора.'
      });
    }
  });

  /**
   * POST /api/auth/admin/logout — выход администратора.
   */
  router.post('/auth/admin/logout', (req, res) => {
    clearSessionCookie(res, req, ADMIN_COOKIE_NAME);
    return res.json({ success: true, message: 'Сессия администратора завершена.' });
  });

  /**
   * GET /api/admin/appeals — просмотр всех жалоб клиентов администратором.
   */
  router.get('/admin/appeals', async (req, res) => {
    try {
      const admin = getAdminSession(req);
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: 'Доступ разрешён только авторизованным администраторам.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT id, appeal_number, client_id, last_name, first_name, middle_name,
                phone, email, oms_policy, region, registration_address,
                medical_org, doctor_name, event_date, care_type, category,
                description, requirements, attachments, response_method,
                status, admin_comment, reviewed_by, reviewed_at, created_at, updated_at
         FROM client_appeals
         ORDER BY created_at DESC, id DESC`
      );

      const statusFilter = String(req.query.status || '').trim();
      const categoryFilter = String(req.query.category || '').trim();
      const queryText = String(req.query.q || '').trim().toLowerCase();
      const policyDigits = normalizePolicy(queryText);

      let filtered = rows;
      if (statusFilter && statusFilter !== 'all') {
        filtered = filtered.filter((r) => r.status === statusFilter);
      }
      if (categoryFilter && categoryFilter !== 'all') {
        filtered = filtered.filter((r) => r.category === categoryFilter);
      }
      if (queryText) {
        filtered = filtered.filter((r) => {
          const fullName = `${r.last_name || ''} ${r.first_name || ''} ${r.middle_name || ''}`.toLowerCase();
          return (
            String(r.appeal_number || '').toLowerCase().includes(queryText) ||
            fullName.includes(queryText) ||
            String(r.medical_org || '').toLowerCase().includes(queryText) ||
            (policyDigits && String(r.oms_policy || '').includes(policyDigits))
          );
        });
      }

      return res.json({
        success: true,
        allowedStatuses: ALLOWED_APPEAL_STATUSES,
        stats: buildAppealStats(rows),
        appeals: filtered.map(mapAppealRow)
      });
    } catch (error) {
      console.error('Ошибка загрузки жалоб для администратора:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при получении списка жалоб.'
      });
    }
  });

  /**
   * PATCH /api/admin/appeals/:id — обработка жалобы администратором (смена статуса и комментарий).
   */
  router.patch('/admin/appeals/:id', async (req, res) => {
    try {
      const admin = getAdminSession(req);
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: 'Доступ разрешён только авторизованным администраторам.'
        });
      }

      const appealId = Number(req.params.id);
      if (!Number.isInteger(appealId) || appealId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Некорректный идентификатор обращения.'
        });
      }

      const { status, adminComment } = req.body || {};
      const cleanStatus = String(status || '').trim();
      const cleanComment = String(adminComment || '').trim() || null;

      if (!ALLOWED_APPEAL_STATUSES.includes(cleanStatus)) {
        return res.status(400).json({
          success: false,
          message: `Недопустимый статус. Разрешены: ${ALLOWED_APPEAL_STATUSES.join(', ')}.`
        });
      }

      const reviewerLabel = admin.fullName || admin.login;
      const [updateResult] = await res.locals.pool.query(
        `UPDATE client_appeals
         SET status = ?, admin_comment = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ?`,
        [cleanStatus, cleanComment, reviewerLabel, appealId]
      );

      if (!updateResult || updateResult.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Обращение с указанным ID не найдено.'
        });
      }

      const [updatedRows] = await res.locals.pool.query(
        `SELECT id, appeal_number, client_id, last_name, first_name, middle_name,
                phone, email, oms_policy, region, registration_address,
                medical_org, doctor_name, event_date, care_type, category,
                description, requirements, attachments, response_method,
                status, admin_comment, reviewed_by, reviewed_at, created_at, updated_at
         FROM client_appeals
         WHERE id = ?
         LIMIT 1`,
        [appealId]
      );

      return res.json({
        success: true,
        message: 'Статус обращения и решение администратора сохранены.',
        appeal: updatedRows.length > 0 ? mapAppealRow(updatedRows[0]) : null
      });
    } catch (error) {
      console.error('Ошибка обработки обращения администратором:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при обновлении обращения.'
      });
    }
  });

  /**
   * GET /api/admin/clients — просмотр реестра зарегистрированных клиентов (для администратора).
   */
  router.get('/admin/clients', async (req, res) => {
    try {
      const admin = getAdminSession(req);
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: 'Доступ разрешён только авторизованным администраторам.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT c.id, c.last_name, c.first_name, c.middle_name, c.birth_date,
                c.phone, c.email, c.oms_policy, c.region, c.registration_address,
                c.created_at, COUNT(a.id) AS appeals_count
         FROM registered_clients c
         LEFT JOIN client_appeals a ON a.client_id = c.id
         GROUP BY c.id
         ORDER BY c.created_at DESC, c.id DESC`
      );

      return res.json({
        success: true,
        clients: rows.map((row) => ({
          ...mapClientRow(row),
          appealsCount: Number(row.appeals_count || 0)
        }))
      });
    } catch (error) {
      console.error('Ошибка загрузки реестра клиентов:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при получении списка клиентов.'
      });
    }
  });

  /**
   * POST /api/appeals — сохранение обращения в таблицу client_appeals (только для зарегистрированных клиентов).
   */
  router.post('/appeals', handleUpload, async (req, res) => {
    try {
      const body = req.body || {};

      const cleanLastName = String(body.lastName || '').trim();
      const cleanFirstName = String(body.firstName || '').trim();
      const cleanMiddleName = String(body.middleName || '').trim() || null;
      const cleanPhone = String(body.phone || '').trim();
      const cleanEmail = String(body.email || '').trim();
      const cleanPolicy = normalizePolicy(body.omsPolicy);
      const cleanRegion = String(body.region || '').trim();
      const cleanAddress = String(body.registrationAddress || '').trim() || null;
      const cleanMedicalOrg = String(body.medicalOrg || '').trim();
      const cleanDoctorName = String(body.doctorName || '').trim() || null;
      const cleanEventDate = String(body.eventDate || '').trim();
      const cleanCareType = String(body.careType || '').trim() || 'Амбулаторная (поликлиника)';
      const cleanCategory = String(body.category || '').trim();
      const cleanDescription = String(body.description || '').trim();
      const cleanResponseMethod = String(body.responseMethod || '').trim() || 'На электронную почту';
      const requirements = parseRequirements(body.requirements);

      const consentPersonalData = parseBooleanFlag(body.consentPersonalData);
      const consentTruthfulness = parseBooleanFlag(body.consentTruthfulness);

      if (
        !cleanLastName ||
        !cleanFirstName ||
        !cleanPhone ||
        !cleanEmail ||
        !cleanRegion ||
        !cleanMedicalOrg ||
        !cleanEventDate ||
        !cleanCategory ||
        !cleanDescription
      ) {
        return res.status(400).json({
          success: false,
          message: 'Пожалуйста, заполните все обязательные поля, отмеченные звёздочкой (*).'
        });
      }

      if (!isValidEmail(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Укажите корректный адрес электронной почты.'
        });
      }

      if (!isValidPolicy(cleanPolicy)) {
        return res.status(400).json({
          success: false,
          message: 'Укажите корректный 16-значный номер полиса ОМС.'
        });
      }

      if (!consentPersonalData) {
        return res.status(400).json({
          success: false,
          message: 'Необходимо дать согласие на обработку персональных данных по 152-ФЗ.'
        });
      }

      // Проверяем наличие клиента в таблице зарегистрированных клиентов
      const [clients] = await res.locals.pool.query(
        'SELECT id FROM registered_clients WHERE oms_policy = ? LIMIT 1',
        [cleanPolicy]
      );

      if (clients.length === 0) {
        return res.status(403).json({
          success: false,
          registered: false,
          redirectTo: '/register.html',
          message:
            'Вы не зарегистрированы в нашей страховой компании «РЕСО-мед». Пройдите регистрацию нового клиента, чтобы отправить обращение.'
        });
      }

      const clientId = clients[0].id;
      const appealNumber = generateAppealNumber();
      const attachmentsMeta = (req.files || []).map((file) => ({
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size
      }));

      await res.locals.pool.query(
        `INSERT INTO client_appeals (
          appeal_number, client_id, last_name, first_name, middle_name,
          phone, email, oms_policy, region, registration_address,
          medical_org, doctor_name, event_date, care_type, category,
          description, requirements, attachments, response_method,
          consent_personal_data, consent_truthfulness
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          appealNumber,
          clientId,
          cleanLastName,
          cleanFirstName,
          cleanMiddleName,
          cleanPhone,
          cleanEmail,
          cleanPolicy,
          cleanRegion,
          cleanAddress,
          cleanMedicalOrg,
          cleanDoctorName,
          cleanEventDate,
          cleanCareType,
          cleanCategory,
          cleanDescription,
          JSON.stringify(requirements),
          JSON.stringify(attachmentsMeta),
          cleanResponseMethod,
          consentPersonalData ? 1 : 0,
          consentTruthfulness ? 1 : 0
        ]
      );

      return res.status(201).json({
        success: true,
        appealNumber,
        status: 'Зарегистрировано',
        message: `Обращение № ${appealNumber} успешно сохранено и принято к рассмотрению (до 30 календарных дней по 59-ФЗ).`
      });
    } catch (error) {
      console.error('Ошибка при сохранении обращения:', error);
      return res.status(500).json({
        success: false,
        message: 'Внутренняя ошибка сервера при сохранении обращения.'
      });
    }
  });

  /**
   * GET /api/appeals/status?number=...&policy=... — проверка статуса поданной жалобы.
   */
  router.get('/appeals/status', async (req, res) => {
    try {
      const appealNumber = String(req.query.number || '').trim().toUpperCase();
      const policy = normalizePolicy(req.query.policy);

      if (!appealNumber || !isValidPolicy(policy)) {
        return res.status(400).json({
          success: false,
          message: 'Укажите номер обращения (например, RM-2026-123456) и 16 цифр полиса ОМС.'
        });
      }

      const [rows] = await res.locals.pool.query(
        `SELECT appeal_number, status, category, medical_org, event_date, response_method, admin_comment, reviewed_at, created_at, updated_at
         FROM client_appeals
         WHERE appeal_number = ? AND oms_policy = ?
         LIMIT 1`,
        [appealNumber, policy]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          found: false,
          message: 'Обращение с указанным номером и полисом ОМС не найдено.'
        });
      }

      const row = rows[0];
      return res.json({
        success: true,
        found: true,
        appeal: {
          appealNumber: row.appeal_number,
          status: row.status,
          category: row.category,
          medicalOrg: row.medical_org,
          eventDate: row.event_date,
          responseMethod: row.response_method,
          adminComment: row.admin_comment || '',
          reviewedAt: row.reviewed_at || null,
          createdAt: row.created_at,
          updatedAt: row.updated_at || row.created_at
        }
      });
    } catch (error) {
      console.error('Ошибка проверки статуса обращения:', error);
      return res.status(500).json({
        success: false,
        message: 'Ошибка сервера при поиске обращения.'
      });
    }
  });

  return router;
}

module.exports = {
  createApiRouter,
  normalizePolicy,
  isValidPolicy,
  isValidEmail
};
