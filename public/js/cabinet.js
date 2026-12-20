(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const {
      extractDigits,
      formatPolicy,
      attachPolicyMask,
      escapeHtml,
      formatDateRu,
      formatDateTimeRu,
      getStatusBadgeClass,
      showToast
    } = window.ResoCommon;

    const authView = document.getElementById('cabinetAuthView');
    const dashboardView = document.getElementById('cabinetDashboardView');
    const authAlert = document.getElementById('cabinetAuthAlert');
    const dashboardAlert = document.getElementById('cabDashboardAlert');

    const tabLoginBtn = document.getElementById('tabLoginBtn');
    const tabActivateBtn = document.getElementById('tabActivateBtn');
    const loginForm = document.getElementById('clientLoginForm');
    const activateForm = document.getElementById('clientActivateForm');

    const loginPolicy = document.getElementById('loginPolicy');
    const loginPassword = document.getElementById('loginPassword');
    const loginSubmitBtn = document.getElementById('clientLoginSubmitBtn');

    const actPolicy = document.getElementById('actPolicy');
    const actLastName = document.getElementById('actLastName');
    const actEmail = document.getElementById('actEmail');
    const actPassword = document.getElementById('actPassword');
    const actSubmitBtn = document.getElementById('clientActivateSubmitBtn');

    const cabClientName = document.getElementById('cabClientName');
    const cabClientMeta = document.getElementById('cabClientMeta');
    const cabLogoutBtn = document.getElementById('cabLogoutBtn');
    const cabRefreshBtn = document.getElementById('cabRefreshBtn');
    const cabSearchInput = document.getElementById('cabSearchInput');
    const cabStatusFilter = document.getElementById('cabStatusFilter');
    const cabApplyFilterBtn = document.getElementById('cabApplyFilterBtn');
    const cabAppealsList = document.getElementById('cabAppealsList');

    const statTotal = document.getElementById('cabStatTotal');
    const statNew = document.getElementById('cabStatNew');
    const statWork = document.getElementById('cabStatWork');
    const statDone = document.getElementById('cabStatDone');

    attachPolicyMask(loginPolicy);
    attachPolicyMask(actPolicy);

    function showAuthAlert(type, message) {
      authAlert.className = `form-alert visible ${type}`;
      authAlert.textContent = message;
    }

    function clearAuthAlert() {
      authAlert.className = 'form-alert';
      authAlert.textContent = '';
    }

    function showDashboardAlert(type, message) {
      dashboardAlert.className = `form-alert visible ${type}`;
      dashboardAlert.textContent = message;
    }

    function clearDashboardAlert() {
      dashboardAlert.className = 'form-alert';
      dashboardAlert.textContent = '';
    }

    function switchAuthTab(tab) {
      clearAuthAlert();
      const isLogin = tab === 'login';
      tabLoginBtn.classList.toggle('active', isLogin);
      tabActivateBtn.classList.toggle('active', !isLogin);
      loginForm.style.display = isLogin ? 'block' : 'none';
      activateForm.style.display = isLogin ? 'none' : 'block';
    }

    tabLoginBtn.addEventListener('click', () => switchAuthTab('login'));
    tabActivateBtn.addEventListener('click', () => switchAuthTab('activate'));

    function renderClientProfile(client) {
      const fullName = [client.lastName, client.firstName, client.middleName]
        .filter(Boolean)
        .join(' ');
      cabClientName.textContent = fullName || 'Застрахованный гражданин';
      cabClientMeta.innerHTML = `
        <span><strong>Полис ОМС:</strong> ${escapeHtml(formatPolicy(client.omsPolicy))}</span>
        <span><strong>Телефон:</strong> ${escapeHtml(client.phone || '—')}</span>
        <span><strong>E-mail:</strong> ${escapeHtml(client.email || '—')}</span>
        <span><strong>Регион:</strong> ${escapeHtml(client.region || '—')}</span>
      `;
    }

    function renderStats(stats) {
      statTotal.textContent = stats.total || 0;
      statNew.textContent = stats.registered || 0;
      statWork.textContent = (stats.inProgress || 0) + (stats.review || 0) + (stats.needsInfo || 0);
      statDone.textContent = (stats.resolved || 0) + (stats.rejected || 0);
    }

    function renderAppeals(appeals) {
      if (!appeals || appeals.length === 0) {
        cabAppealsList.innerHTML = `
          <div class="empty-state-box">
            <p style="margin: 0 0 12px; font-size: 16px;">У вас пока нет обращений по выбранным параметрам.</p>
            <a href="/" class="btn btn-primary btn-sm">Подать жалобу</a>
          </div>
        `;
        return;
      }

      cabAppealsList.innerHTML = appeals
        .map((a) => {
          const reqsHtml =
            a.requirements && a.requirements.length > 0
              ? `<div style="font-size: 13.5px; color: #475450; margin-top: 6px;">
                   <strong>Требования:</strong> ${a.requirements.map(escapeHtml).join('; ')}
                 </div>`
              : '';

          const filesHtml =
            a.attachments && a.attachments.length > 0
              ? `<div style="font-size: 13.5px; color: #475450; margin-top: 4px;">
                   <strong>Приложенные файлы:</strong> ${a.attachments
                     .map((f) => escapeHtml(f.originalName || 'файл'))
                     .join(', ')}
                 </div>`
              : '';

          const commentHtml = a.adminComment
            ? `<div class="admin-response-box">
                 <strong>Ответ / решение специалиста СМК:</strong><br/>
                 ${escapeHtml(a.adminComment)}
                 <div style="font-size: 12.5px; color: #3d6b58; margin-top: 6px;">
                   ${a.reviewedBy ? `Обработал(а): ${escapeHtml(a.reviewedBy)}` : ''}
                   ${a.reviewedAt ? ` &bull; ${escapeHtml(formatDateTimeRu(a.reviewedAt))}` : ''}
                 </div>
               </div>`
            : `<div style="font-size: 13px; color: #777; margin-top: 8px;">
                 Обращение находится на рассмотрении в страховой медицинской компании (до 30 календарных дней по 59-ФЗ).
               </div>`;

          return `
            <article class="appeal-card">
              <div class="appeal-card-top">
                <div>
                  <div class="appeal-number-title">Обращение № ${escapeHtml(a.appealNumber)}</div>
                  <div style="font-size: 14px; color: #2b4a3e; font-weight: 700; margin-top: 2px;">
                    ${escapeHtml(a.category)}
                  </div>
                </div>
                <span class="${getStatusBadgeClass(a.status)}">${escapeHtml(a.status)}</span>
              </div>

              <div class="appeal-meta-row">
                <span><strong>Подано:</strong> ${escapeHtml(formatDateTimeRu(a.createdAt))}</span>
                <span><strong>Дата события:</strong> ${escapeHtml(formatDateRu(a.eventDate))}</span>
                <span><strong>Медорганизация:</strong> ${escapeHtml(a.medicalOrg)}</span>
                ${a.doctorName ? `<span><strong>Врач:</strong> ${escapeHtml(a.doctorName)}</span>` : ''}
                <span><strong>Способ ответа:</strong> ${escapeHtml(a.responseMethod)}</span>
              </div>

              <div class="appeal-description-box">${escapeHtml(a.description)}</div>
              ${reqsHtml}
              ${filesHtml}
              ${commentHtml}
            </article>
          `;
        })
        .join('');
    }

    async function loadMyAppeals() {
      clearDashboardAlert();
      const params = new URLSearchParams();
      const status = cabStatusFilter.value;
      const q = cabSearchInput.value.trim();
      if (status && status !== 'all') params.set('status', status);
      if (q) params.set('q', q);

      try {
        const res = await fetch(`/api/cabinet/appeals?${params.toString()}`);
        if (res.status === 401) {
          showAuthView();
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.success) {
          showDashboardAlert('error', data.message || 'Не удалось загрузить ваши жалобы.');
          return;
        }
        renderStats(data.stats || {});
        renderAppeals(data.appeals || []);
      } catch {
        showDashboardAlert('error', 'Ошибка сети при загрузке списка обращений.');
      }
    }

    function showAuthView() {
      authView.style.display = 'block';
      dashboardView.style.display = 'none';
    }

    async function showDashboardView(client) {
      authView.style.display = 'none';
      dashboardView.style.display = 'block';
      renderClientProfile(client);
      await loadMyAppeals();
    }

    async function checkSession() {
      try {
        const res = await fetch('/api/auth/client/me');
        const data = await res.json();
        if (res.ok && data.authenticated && data.client) {
          await showDashboardView(data.client);
        } else {
          showAuthView();
        }
      } catch {
        showAuthView();
      }
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAuthAlert();

      const policyDigits = extractDigits(loginPolicy.value);
      const password = loginPassword.value;

      if (policyDigits.length !== 16 || !password) {
        showAuthAlert('error', 'Введите 16 цифр полиса ОМС и пароль.');
        return;
      }

      loginSubmitBtn.disabled = true;
      loginSubmitBtn.textContent = 'Вход...';

      try {
        const res = await fetch('/api/auth/client/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ omsPolicy: policyDigits, password })
        });
        const data = await res.json();

        if (res.status === 403 && data.needsActivation) {
          actPolicy.value = formatPolicy(policyDigits);
          switchAuthTab('activate');
          showAuthAlert('error', data.message);
          return;
        }

        if (!res.ok || !data.success) {
          showAuthAlert('error', data.message || 'Не удалось выполнить вход.');
          return;
        }

        loginForm.reset();
        showToast('Вход в личный кабинет выполнен.');
        await showDashboardView(data.client);
      } catch {
        showAuthAlert('error', 'Ошибка сети при попытке входа.');
      } finally {
        loginSubmitBtn.disabled = false;
        loginSubmitBtn.textContent = 'Войти в личный кабинет';
      }
    });

    activateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAuthAlert();

      const policyDigits = extractDigits(actPolicy.value);
      const lastName = actLastName.value.trim();
      const email = actEmail.value.trim();
      const password = actPassword.value;

      if (policyDigits.length !== 16 || !lastName || !email || password.length < 6) {
        showAuthAlert(
          'error',
          'Укажите 16 цифр полиса ОМС, фамилию, e-mail и пароль длиной от 6 символов.'
        );
        return;
      }

      actSubmitBtn.disabled = true;
      actSubmitBtn.textContent = 'Активация...';

      try {
        const res = await fetch('/api/auth/client/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            omsPolicy: policyDigits,
            lastName,
            email,
            password
          })
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          showAuthAlert('error', data.message || 'Не удалось активировать доступ.');
          return;
        }

        activateForm.reset();
        showToast('Пароль установлен, вход выполнен.');
        await showDashboardView(data.client);
      } catch {
        showAuthAlert('error', 'Ошибка сети при активации доступа.');
      } finally {
        actSubmitBtn.disabled = false;
        actSubmitBtn.textContent = 'Установить пароль и войти';
      }
    });

    cabLogoutBtn.addEventListener('click', async () => {
      await fetch('/api/auth/client/logout', { method: 'POST' });
      showToast('Вы вышли из личного кабинета.');
      showAuthView();
    });

    cabRefreshBtn.addEventListener('click', loadMyAppeals);
    cabApplyFilterBtn.addEventListener('click', loadMyAppeals);
    cabStatusFilter.addEventListener('change', loadMyAppeals);
    cabSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        loadMyAppeals();
      }
    });

    checkSession();
  });
})();
