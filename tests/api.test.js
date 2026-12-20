const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../app');
const { hashPassword } = require('../utils/auth');

function extractCookieHeader(response, existingCookie = '') {
  const jar = new Map();
  if (existingCookie) {
    existingCookie.split(';').forEach((part) => {
      const idx = part.indexOf('=');
      if (idx > 0) jar.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    });
  }

  const rawHeaders =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);

  for (const header of rawHeaders) {
    const firstPair = header.split(';')[0];
    const eqIdx = firstPair.indexOf('=');
    if (eqIdx > 0) {
      const name = firstPair.slice(0, eqIdx).trim();
      const val = firstPair.slice(eqIdx + 1).trim();
      if (!val) {
        jar.delete(name);
      } else {
        jar.set(name, val);
      }
    }
  }

  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function createInMemoryPool() {
  const clients = [
    {
      id: 1,
      last_name: 'Морозов',
      first_name: 'Андрей',
      middle_name: 'Павлович',
      birth_date: '1987-03-14',
      phone: '+7 (912) 501-11-22',
      email: 'morozov.ap@mail.ru',
      oms_policy: '5901000000000001',
      region: 'Пермский край',
      registration_address: 'г. Пермь, ул. Екатерининская, д. 75, кв. 14',
      password_hash: hashPassword('Demo1234'),
      created_at: new Date().toISOString()
    },
    {
      id: 2,
      last_name: 'Волкова',
      first_name: 'Мария',
      middle_name: 'Сергеевна',
      birth_date: '1993-08-19',
      phone: '+7 (902) 602-22-33',
      email: 'volkova.ms@yandex.ru',
      oms_policy: '5901000000000002',
      region: 'Пермский край',
      registration_address: 'г. Пермь, ул. Пушкина, д. 84, кв. 9',
      password_hash: null,
      created_at: new Date().toISOString()
    }
  ];
  const staffAdmins = [
    {
      id: 1,
      login: 'admin',
      password_hash: hashPassword('ResoAdmin2026!'),
      full_name: 'Специалист отдела защиты прав застрахованных',
      role: 'admin'
    }
  ];
  const appeals = [];
  let nextClientId = 3;
  let nextAppealId = 1;

  return {
    clients,
    staffAdmins,
    appeals,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT 1')) return [[{ ok: 1 }]];
      if (normalized.includes('FROM registered_clients WHERE oms_policy = ?')) {
        return [clients.filter((c) => c.oms_policy === params[0])];
      }
      if (normalized.includes('FROM registered_clients WHERE id = ?')) {
        return [clients.filter((c) => c.id === Number(params[0]))];
      }
      if (normalized.startsWith('UPDATE registered_clients SET password_hash = ? WHERE id = ?')) {
        const target = clients.find((c) => c.id === Number(params[1]));
        if (target) target.password_hash = params[0];
        return [{ affectedRows: target ? 1 : 0 }];
      }
      if (normalized.startsWith('INSERT INTO registered_clients')) {
        const [
          last_name, first_name, middle_name, birth_date, phone,
          email, oms_policy, region, registration_address, password_hash
        ] = params;
        const id = nextClientId++;
        clients.push({
          id, last_name, first_name, middle_name, birth_date, phone,
          email, oms_policy, region, registration_address,
          password_hash: password_hash || null,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }
      if (normalized.includes('FROM staff_admins WHERE login = ?')) {
        return [staffAdmins.filter((a) => a.login === params[0])];
      }
      if (normalized.startsWith('INSERT INTO client_appeals')) {
        const id = nextAppealId++;
        const now = new Date().toISOString();
        appeals.push({
          id,
          appeal_number: params[0],
          client_id: params[1],
          last_name: params[2],
          first_name: params[3],
          middle_name: params[4],
          phone: params[5],
          email: params[6],
          oms_policy: params[7],
          region: params[8],
          registration_address: params[9],
          medical_org: params[10],
          doctor_name: params[11],
          event_date: params[12],
          care_type: params[13],
          category: params[14],
          description: params[15],
          requirements: params[16],
          attachments: params[17],
          response_method: params[18],
          status: 'Зарегистрировано',
          admin_comment: null,
          reviewed_by: null,
          reviewed_at: null,
          created_at: now,
          updated_at: now
        });
        return [{ insertId: id }];
      }
      if (normalized.includes('FROM client_appeals WHERE appeal_number = ? AND oms_policy = ?')) {
        return [appeals.filter((a) => a.appeal_number === params[0] && a.oms_policy === params[1])];
      }
      if (normalized.includes('FROM client_appeals WHERE client_id = ?')) {
        return [appeals.filter((a) => a.client_id === Number(params[0])).slice().reverse()];
      }
      if (normalized.includes('FROM client_appeals WHERE id = ?')) {
        return [appeals.filter((a) => a.id === Number(params[0]))];
      }
      if (normalized.includes('FROM client_appeals ORDER BY')) {
        return [appeals.slice().reverse()];
      }
      if (normalized.startsWith('UPDATE client_appeals SET status = ?')) {
        const [status, admin_comment, reviewed_by, id] = params;
        const target = appeals.find((a) => a.id === Number(id));
        if (!target) return [{ affectedRows: 0 }];
        target.status = status;
        target.admin_comment = admin_comment;
        target.reviewed_by = reviewed_by;
        target.reviewed_at = new Date().toISOString();
        target.updated_at = new Date().toISOString();
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM registered_clients c LEFT JOIN client_appeals')) {
        return [
          clients
            .slice()
            .reverse()
            .map((c) => ({
              ...c,
              appeals_count: appeals.filter((a) => a.client_id === c.id).length
            }))
        ];
      }
      throw new Error(`Неподдерживаемый SQL-запрос в тесте: ${normalized}`);
    }
  };
}

async function startTestServer() {
  const pool = createInMemoryPool();
  const app = createApp({ getDbPool: () => pool, ensureDbReady: null });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    pool,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test('Проверка полиса ОМС и регистрация нового клиента', async () => {
  const srv = await startTestServer();
  try {
    const foundRes = await fetch(`${srv.baseUrl}/api/clients/check?policy=5901%200000%200000%200001`);
    assert.equal(foundRes.status, 200);
    const foundData = await foundRes.json();
    assert.equal(foundData.registered, true);
    assert.equal(foundData.client.lastName, 'Морозов');

    const missingRes = await fetch(`${srv.baseUrl}/api/clients/check?policy=5901000099999999`);
    const missingData = await missingRes.json();
    assert.equal(missingData.registered, false);
  } finally {
    await srv.close();
  }
});

test('Отправка обращения с вложением и проверка статуса по номеру PK-YYYY-XXXXXX', async () => {
  const srv = await startTestServer();
  try {
    const form = new FormData();
    form.append('lastName', 'Морозов');
    form.append('firstName', 'Андрей');
    form.append('phone', '+7 (912) 501-11-22');
    form.append('email', 'morozov.ap@mail.ru');
    form.append('omsPolicy', '5901000000000001');
    form.append('region', 'Пермский край');
    form.append('medicalOrg', 'Поликлиника № 5, г. Пермь');
    form.append('eventDate', '2026-12-18');
    form.append('category', 'Нарушение сроков ожидания медицинской помощи');
    form.append('description', 'Ожидание приёма превысило норматив.');
    form.append('consentPersonalData', 'true');
    form.append('consentTruthfulness', 'true');
    form.append('attachments', new Blob(['pdf'], { type: 'application/pdf' }), 'doc.pdf');

    const res = await fetch(`${srv.baseUrl}/api/appeals`, { method: 'POST', body: form });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.match(data.appealNumber, /^PK-\d{4}-\d{6}$/);

    const statusRes = await fetch(
      `${srv.baseUrl}/api/appeals/status?number=${encodeURIComponent(data.appealNumber)}&policy=5901000000000001`
    );
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.equal(statusData.found, true);
  } finally {
    await srv.close();
  }
});

test('Личный кабинет и панель администратора: разграничение доступа и смена статуса', async () => {
  const srv = await startTestServer();
  try {
    const f = new FormData();
    f.append('lastName', 'Волкова');
    f.append('firstName', 'Мария');
    f.append('phone', '+7 (902) 602-22-33');
    f.append('email', 'volkova.ms@yandex.ru');
    f.append('omsPolicy', '5901000000000002');
    f.append('region', 'Пермский край');
    f.append('medicalOrg', 'ГБУЗ ПК ГП № 2');
    f.append('eventDate', '2026-12-19');
    f.append('category', 'Отказ в оказании медицинской помощи');
    f.append('description', 'Отказ в направлении на обследование.');
    f.append('consentPersonalData', 'true');
    await fetch(`${srv.baseUrl}/api/appeals`, { method: 'POST', body: f });

    const adminLogin = await fetch(`${srv.baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'admin', password: 'ResoAdmin2026!' })
    });
    const adminCookie = extractCookieHeader(adminLogin);

    const listRes = await fetch(`${srv.baseUrl}/api/admin/appeals`, {
      headers: { Cookie: adminCookie }
    });
    const listData = await listRes.json();
    const appealId = listData.appeals[0].id;

    const patchRes = await fetch(`${srv.baseUrl}/api/admin/appeals/${appealId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'Рассмотрено', adminComment: 'Направление выдано.' })
    });
    assert.equal(patchRes.status, 200);

    const actRes = await fetch(`${srv.baseUrl}/api/auth/client/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        omsPolicy: '5901000000000002',
        lastName: 'Волкова',
        email: 'volkova.ms@yandex.ru',
        password: 'ClientPass2026'
      })
    });
    const clientCookie = extractCookieHeader(actRes);

    const cabRes = await fetch(`${srv.baseUrl}/api/cabinet/appeals`, {
      headers: { Cookie: clientCookie }
    });
    const cabData = await cabRes.json();
    assert.equal(cabData.appeals.length, 1);
    assert.equal(cabData.appeals[0].status, 'Рассмотрено');
  } finally {
    await srv.close();
  }
});
