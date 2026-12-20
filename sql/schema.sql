-- Схема базы данных для сервиса обращений СМК «РЕСО-мед» (Пермский филиал)
-- Совместима с MySQL 5.7+ / MySQL 8.0+ (InnoDB, utf8mb4)

-- 1. Таблица «Зарегистрированные клиенты»
CREATE TABLE IF NOT EXISTS registered_clients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  last_name VARCHAR(100) NOT NULL COMMENT 'Фамилия застрахованного',
  first_name VARCHAR(100) NOT NULL COMMENT 'Имя застрахованного',
  middle_name VARCHAR(100) NULL COMMENT 'Отчество застрахованного',
  birth_date DATE NULL COMMENT 'Дата рождения',
  phone VARCHAR(30) NOT NULL COMMENT 'Контактный телефон',
  email VARCHAR(150) NOT NULL COMMENT 'Электронная почта',
  oms_policy VARCHAR(16) NOT NULL UNIQUE COMMENT 'Номер полиса ОМС (16 цифр)',
  region VARCHAR(150) NULL COMMENT 'Субъект РФ',
  registration_address VARCHAR(255) NULL COMMENT 'Адрес регистрации',
  password_hash VARCHAR(255) NULL COMMENT 'Хэш пароля для личного кабинета (scrypt)',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата добавления записи',
  INDEX idx_clients_region (region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Таблица «Обращения клиентов»
CREATE TABLE IF NOT EXISTS client_appeals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  appeal_number VARCHAR(32) NOT NULL UNIQUE COMMENT 'Регистрационный номер обращения',
  client_id INT NOT NULL COMMENT 'Ссылка на зарегистрированного клиента',
  last_name VARCHAR(100) NOT NULL COMMENT 'Фамилия заявителя',
  first_name VARCHAR(100) NOT NULL COMMENT 'Имя заявителя',
  middle_name VARCHAR(100) NULL COMMENT 'Отчество заявителя',
  phone VARCHAR(30) NOT NULL COMMENT 'Телефон заявителя',
  email VARCHAR(150) NOT NULL COMMENT 'Электронная почта заявителя',
  oms_policy VARCHAR(16) NOT NULL COMMENT 'Полис ОМС (16 цифр)',
  region VARCHAR(150) NOT NULL COMMENT 'Субъект РФ',
  registration_address VARCHAR(255) NULL COMMENT 'Адрес регистрации',
  medical_org VARCHAR(255) NOT NULL COMMENT 'Медицинская организация',
  doctor_name VARCHAR(200) NULL COMMENT 'ФИО врача',
  event_date DATE NOT NULL COMMENT 'Дата приёма / события',
  care_type VARCHAR(120) NOT NULL COMMENT 'Вид медицинской помощи',
  category VARCHAR(150) NOT NULL COMMENT 'Категория обращения',
  description TEXT NOT NULL COMMENT 'Суть обращения',
  requirements TEXT NULL COMMENT 'Выбранные требования (JSON-массив)',
  attachments TEXT NULL COMMENT 'Прикреплённые материалы (JSON-массив метаданных)',
  response_method VARCHAR(80) NOT NULL COMMENT 'Способ получения ответа',
  consent_personal_data TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Согласие по 152-ФЗ',
  consent_truthfulness TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Подтверждение достоверности',
  status VARCHAR(50) NOT NULL DEFAULT 'Зарегистрировано' COMMENT 'Статус рассмотрения',
  admin_comment TEXT NULL COMMENT 'Комментарий / решение администратора',
  reviewed_by VARCHAR(150) NULL COMMENT 'Сотрудник, обработавший обращение',
  reviewed_at DATETIME NULL COMMENT 'Дата и время обработки обращения',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата подачи обращения',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Дата обновления',
  INDEX idx_appeals_policy_status (oms_policy, status),
  INDEX idx_appeals_created_at (created_at),
  CONSTRAINT fk_appeals_client
    FOREIGN KEY (client_id) REFERENCES registered_clients(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Таблица «Сотрудники и администраторы»
CREATE TABLE IF NOT EXISTS staff_admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  login VARCHAR(80) NOT NULL UNIQUE COMMENT 'Логин администратора',
  password_hash VARCHAR(255) NOT NULL COMMENT 'Хэш пароля (scrypt)',
  full_name VARCHAR(150) NOT NULL COMMENT 'ФИО и должность сотрудника',
  role VARCHAR(50) NOT NULL DEFAULT 'admin' COMMENT 'Роль доступа',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата создания учётной записи'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Стартовый набор тестовых клиентов
INSERT IGNORE INTO registered_clients
  (last_name, first_name, middle_name, birth_date, phone, email, oms_policy, region, registration_address)
VALUES
  ('Морозов', 'Андрей', 'Павлович', '1987-03-14', '+7 (912) 501-11-22', 'morozov.ap@mail.ru', '5901000000000001', 'Пермский край', 'г. Пермь, ул. Екатерининская, д. 75, кв. 14'),
  ('Волкова', 'Мария', 'Сергеевна', '1993-08-19', '+7 (902) 602-22-33', 'volkova.ms@yandex.ru', '5901000000000002', 'Пермский край', 'г. Пермь, ул. Пушкина, д. 84, кв. 9'),
  ('Новиков', 'Игорь', 'Олегович', '1981-12-02', '+7 (950) 703-33-44', 'novikov.io@bk.ru', '5901000000000003', 'Пермский край', 'г. Кунгур, ул. Ленина, д. 41, кв. 3'),
  ('Лебедева', 'Ольга', 'Николаевна', '1990-06-27', '+7 (919) 804-44-55', 'lebedeva.on@gmail.com', '5901000000000004', 'Свердловская область', 'г. Екатеринбург, ул. Малышева, д. 53, кв. 22'),
  ('Фёдоров', 'Максим', 'Дмитриевич', '1986-10-09', '+7 (922) 905-55-66', 'fedorov.md@mail.ru', '5901000000000005', 'Пермский край', 'г. Пермь, ул. Революции, д. 16, кв. 40');
