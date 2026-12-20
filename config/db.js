const mysql = require('mysql2/promise');
const { hashPassword } = require('../utils/auth');

let poolInstance = null;
const initPromises = new WeakMap();

const SEED_CLIENTS = [
  [
    'Морозов',
    'Андрей',
    'Павлович',
    '1987-03-14',
    '+7 (912) 501-11-22',
    'morozov.ap@mail.ru',
    '5901000000000001',
    'Пермский край',
    'г. Пермь, ул. Екатерининская, д. 75, кв. 14'
  ],
  [
    'Волкова',
    'Мария',
    'Сергеевна',
    '1993-08-19',
    '+7 (902) 602-22-33',
    'volkova.ms@yandex.ru',
    '5901000000000002',
    'Пермский край',
    'г. Пермь, ул. Пушкина, д. 84, кв. 9'
  ],
  [
    'Новиков',
    'Игорь',
    'Олегович',
    '1981-12-02',
    '+7 (950) 703-33-44',
    'novikov.io@bk.ru',
    '5901000000000003',
    'Пермский край',
    'г. Кунгур, ул. Ленина, д. 41, кв. 3'
  ],
  [
    'Лебедева',
    'Ольга',
    'Николаевна',
    '1990-06-27',
    '+7 (919) 804-44-55',
    'lebedeva.on@gmail.com',
    '5901000000000004',
    'Свердловская область',
    'г. Екатеринбург, ул. Малышева, д. 53, кв. 22'
  ],
  [
    'Фёдоров',
    'Максим',
    'Дмитриевич',
    '1986-10-09',
    '+7 (922) 905-55-66',
    'fedorov.md@mail.ru',
    '5901000000000005',
    'Пермский край',
    'г. Пермь, ул. Революции, д. 16, кв. 40'
  ]
];

const SEED_CLIENT_POLICIES = SEED_CLIENTS.map((c) => c[6]);

function validateDbEnv() {
  const required = ['DB_HOST', 'DB_USER', 'DB_NAME'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Не заданы переменные окружения для БД: ${missing.join(', ')}. Проверьте файл .env.`
    );
  }
}

function getPool() {
  if (poolInstance) {
    return poolInstance;
  }

  validateDbEnv();

  const config = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    charset: 'utf8mb4',
    connectTimeout: 10000
  };

  if (String(process.env.DB_SSL).toLowerCase() === 'true') {
    config.ssl = { rejectUnauthorized: false };
  }

  poolInstance = mysql.createPool(config);
  return poolInstance;
}

async function ensureColumn(pool, tableName, columnName, columnDefinition) {
  const [cols] = await pool.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  if (cols[0].cnt === 0) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`);
  }
}

async function ensureSchema(pool) {
  const existingPromise = initPromises.get(pool);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS registered_clients (
        id INT AUTO_INCREMENT PRIMARY KEY,
        last_name VARCHAR(100) NOT NULL,
        first_name VARCHAR(100) NOT NULL,
        middle_name VARCHAR(100) NULL,
        birth_date DATE NULL,
        phone VARCHAR(30) NOT NULL,
        email VARCHAR(150) NOT NULL,
        oms_policy VARCHAR(16) NOT NULL UNIQUE,
        region VARCHAR(150) NULL,
        registration_address VARCHAR(255) NULL,
        password_hash VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS client_appeals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        appeal_number VARCHAR(32) NOT NULL UNIQUE,
        client_id INT NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        first_name VARCHAR(100) NOT NULL,
        middle_name VARCHAR(100) NULL,
        phone VARCHAR(30) NOT NULL,
        email VARCHAR(150) NOT NULL,
        oms_policy VARCHAR(16) NOT NULL,
        region VARCHAR(150) NOT NULL,
        registration_address VARCHAR(255) NULL,
        medical_org VARCHAR(255) NOT NULL,
        doctor_name VARCHAR(200) NULL,
        event_date DATE NOT NULL,
        care_type VARCHAR(120) NOT NULL,
        category VARCHAR(150) NOT NULL,
        description TEXT NOT NULL,
        requirements TEXT NULL,
        attachments TEXT NULL,
        response_method VARCHAR(80) NOT NULL,
        consent_personal_data TINYINT(1) NOT NULL DEFAULT 1,
        consent_truthfulness TINYINT(1) NOT NULL DEFAULT 1,
        status VARCHAR(50) NOT NULL DEFAULT 'Зарегистрировано',
        admin_comment TEXT NULL,
        reviewed_by VARCHAR(150) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_appeals_client
          FOREIGN KEY (client_id) REFERENCES registered_clients(id)
          ON DELETE RESTRICT ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS staff_admins (
        id INT AUTO_INCREMENT PRIMARY KEY,
        login VARCHAR(80) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(150) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await ensureColumn(pool, 'registered_clients', 'password_hash', 'VARCHAR(255) NULL');
    await ensureColumn(pool, 'client_appeals', 'admin_comment', 'TEXT NULL');
    await ensureColumn(pool, 'client_appeals', 'reviewed_by', 'VARCHAR(150) NULL');
    await ensureColumn(pool, 'client_appeals', 'reviewed_at', 'DATETIME NULL');
    await ensureColumn(
      pool,
      'client_appeals',
      'updated_at',
      'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
    );

    const defaultClientHash = hashPassword(process.env.DEMO_CLIENT_PASSWORD || 'Demo1234');

    const [rows] = await pool.query('SELECT COUNT(*) AS cnt FROM registered_clients');
    if (rows[0].cnt === 0) {
      const seededRows = SEED_CLIENTS.map((c) => [...c, defaultClientHash]);
      await pool.query(
        `INSERT IGNORE INTO registered_clients
          (last_name, first_name, middle_name, birth_date, phone, email, oms_policy, region, registration_address, password_hash)
         VALUES ?`,
        [seededRows]
      );
    } else {
      await pool.query(
        `UPDATE registered_clients
         SET password_hash = ?
         WHERE oms_policy IN (?) AND (password_hash IS NULL OR password_hash = '')`,
        [defaultClientHash, SEED_CLIENT_POLICIES]
      );
    }

    const adminLogin = String(process.env.ADMIN_LOGIN || 'admin').trim();
    const adminPassword = String(process.env.ADMIN_PASSWORD || 'ResoAdmin2026!');
    const [adminRows] = await pool.query(
      'SELECT id FROM staff_admins WHERE login = ? LIMIT 1',
      [adminLogin]
    );
    if (adminRows.length === 0) {
      await pool.query(
        `INSERT INTO staff_admins (login, password_hash, full_name, role)
         VALUES (?, ?, ?, 'admin')`,
        [
          adminLogin,
          hashPassword(adminPassword),
          'Специалист отдела защиты прав застрахованных'
        ]
      );
    }
  })().catch((err) => {
    initPromises.delete(pool);
    throw err;
  });

  initPromises.set(pool, task);
  return task;
}

module.exports = {
  getPool,
  ensureSchema
};
