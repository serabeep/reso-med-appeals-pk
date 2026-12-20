(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const {
      formatPolicy,
      escapeHtml,
      formatDateRu,
      formatDateTimeRu,
      getStatusBadgeClass,
      showToast
    } = window.ResoCommon;

    const authView = document.getElementById('adminAuthView');
    const dashboardView = document.getElementById('adminDashboardView');
    const authAlert = document.getElementById('adminAuthAlert');
    const dashboardAlert = document.getElementById('adminDashboardAlert');

    const adminLoginForm = document.getElementById('adminLoginForm');
    const adminLoginInput = document.getElementById('adminLoginInput');
    const adminPasswordInput = document.getElementById('adminPasswordInput');
    const adminLoginSubmitBtn = document.getElementById('adminLoginSubmitBtn');

    const adminDisplayName = document.getElementById('adminDisplayName');
    const adminDisplayMeta = document.getElementById('adminDisplayMeta');
    const adminRefreshBtn = document.getElementById('adminRefreshBtn');
    const adminLogoutBtn = document.getElementById('adminLogoutBtn');

    const admStatTotal = document.getElementById('admStatTotal');
    const admStatNew = document.getElementById('admStatNew');
    const admStatWork = document.getElementById('admStatWork');
    const admStatDone = document.getElementById('admStatDone');

    const admTabAppealsBtn = document.getElementById('admTabAppealsBtn');
    const admTabClientsBtn = document.getElementById('admTabClientsBtn');
    const admAppealsTab = document.getElementById('admAppealsTab');
    const admClientsTab = document.getElementById('admClientsTab');

    const admSearchInput = document.getElementById('admSearchInput');
    const admStatusFilter = document.getElementById('admStatusFilter');
    const admCategoryFilter = document.getElementById('admCategoryFilter');
    const admApplyFilterBtn = document.getElementById('admApplyFilterBtn');
    const admAppealsTableBody = document.getElementById('admAppealsTableBody');
    const admClientsTableBody = document.getElementById('admClientsTableBody');

    const processModal = document.getElementById('admProcessModal');
    const modalTitle = document.getElementById('admModalTitle');
    const modalCurrentBadge = document.getElementById('admModalCurrentBadge');
    const modalDetails = document.getElementById('admModalDetails');
    const processForm = document.getElementById('admProcessForm');
    const modalAlert = document.getElementById('admModalAlert');
    const processStatusSelect = document.getElementById('admProcessStatus');
    const processCommentInput = document.getElementById('admProcessComment');
    const saveProcessBtn = document.getElementById('admSaveProcessBtn');
    const closeModalBtn = document.getElementById('admCloseModalBtn');

    let loadedAppeals = [];
    let selectedAppealId = null;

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

    function showModalAlert(type, message) {
      modalAlert.className = `form-alert visible ${type}`;
      modalAlert.textContent = message;
    }

    function clearModalAlert() {
      modalAlert.className = 'form-alert';
      modalAlert.textContent = '';
    }

    function renderStats(stats) {
      admStatTotal.textContent = stats.total || 0;
      admStatNew.textContent = stats.registered || 0;
      admStatWork.textContent = (stats.inProgress || 0) + (stats.review || 0) + (stats.needsInfo || 0);
      admStatDone.textContent = (stats.resolved || 0) + (stats.rejected || 0);
    }

    function renderAppealsTable(appeals) {
      loadedAppeals = appeals || [];
      if (loadedAppeals.length === 0) {
        admAppealsTableBody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align: center; padding: 28px; color: #777;">
              Жалобы по заданным фильтрам не найдены.
            </td>
          </tr>
        `;
        return;
      }

      admAppealsTableBody.innerHTML = loadedAppeals
        .map((a) => {
          const fullName = [a.lastName, a.firstName, a.middleName].filter(Boolean).join(' ');
          return `
            <tr>
              <td>
                <strong>${escapeHtml(a.appealNumber)}</strong><br/>
                <span style="font-size: 12.5px; color: #777;">${escapeHtml(formatDateTimeRu(a.createdAt))}</span>
              </td>
              <td>
                <strong>${escapeHtml(fullName)}</strong><br/>
                <span style="font-size: 12.5px; color: #504e53;">Полис: ${escapeHtml(formatPolicy(a.omsPolicy))}</span><br/>
                <span style="font-size: 12.5px; color: #777;">${escapeHtml(a.phone)}</span>
              </td>
              <td>
                <div style="font-weight: 700; color: #2b4a3e;">${escapeHtml(a.medicalOrg)}</div>
                <div style="font-size: 13px; color: #504e53; margin-top: 2px;">${escapeHtml(a.category)}</div>
                ${a.adminComment ? `<div style="font-size: 12px; color: #0e6b46; margin-top: 4px;">Есть ответ специалиста</div>` : ''}
              </td>
              <td>
                <span class="${getStatusBadgeClass(a.status)}">${escapeHtml(a.status)}</span>
              </td>
              <td>
                <button type="button" class="btn btn-outline btn-sm" data-process-id="${a.id}">Обработать</button>
              </td>
            </tr>
          `;
        })
        .join('');

      admAppealsTableBody.querySelectorAll('[data-process-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.getAttribute('data-process-id'));
          const appeal = loadedAppeals.find((item) => item.id === id);
          if (appeal) openProcessModal(appeal);
        });
      });
    }

    function renderClientsTable(clients) {
      if (!clients || clients.length === 0) {
        admClientsTableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; padding: 28px; color: #777;">
              Зарегистрированные клиенты отсутствуют.
            </td>
          </tr>
        `;
        return;
      }

      admClientsTableBody.innerHTML = clients
        .map((c) => {
          const fullName = [c.lastName, c.firstName, c.middleName].filter(Boolean).join(' ');
          return `
            <tr>
              <td>${c.id}</td>
              <td><strong>${escapeHtml(fullName)}</strong></td>
              <td><code>${escapeHtml(formatPolicy(c.omsPolicy))}</code></td>
              <td>
                ${escapeHtml(c.phone)}<br/>
                <span style="font-size: 12.5px; color: #777;">${escapeHtml(c.email)}</span>
              </td>
              <td>${escapeHtml(c.region || '—')}</td>
              <td><strong>${c.appealsCount || 0}</strong></td>
            </tr>
          `;
        })
        .join('');
    }

    function openProcessModal(appeal) {
      selectedAppealId = appeal.id;
      clearModalAlert();

      const fullName = [appeal.lastName, appeal.firstName, appeal.middleName].filter(Boolean).join(' ');
      modalTitle.textContent = `Обращение № ${appeal.appealNumber}`;
      modalCurrentBadge.className = getStatusBadgeClass(appeal.status);
      modalCurrentBadge.textContent = appeal.status;

      const reqsHtml =
        appeal.requirements && appeal.requirements.length > 0
          ? appeal.requirements.map(escapeHtml).join('; ')
          : 'Не указаны';

      const filesHtml =
        appeal.attachments && appeal.attachments.length > 0
          ? appeal.attachments
              .map((f) => `${escapeHtml(f.originalName || 'файл')} (${Math.round((f.sizeBytes || 0) / 1024)} КБ)`)
              .join(', ')
          : 'Нет приложенных файлов';

      modalDetails.innerHTML = `
        <div class="detail-grid">
          <div><span class="detail-item-label">Заявитель</span><strong>${escapeHtml(fullName)}</strong></div>
          <div><span class="detail-item-label">Полис ОМС</span><strong>${escapeHtml(formatPolicy(appeal.omsPolicy))}</strong></div>
          <div><span class="detail-item-label">Телефон / E-mail</span>${escapeHtml(appeal.phone)} &bull; ${escapeHtml(appeal.email)}</div>
          <div><span class="detail-item-label">Регион и адрес</span>${escapeHtml(appeal.region)}${appeal.registrationAddress ? `, ${escapeHtml(appeal.registrationAddress)}` : ''}</div>
          <div><span class="detail-item-label">Медицинская организация</span><strong>${escapeHtml(appeal.medicalOrg)}</strong></div>
          <div><span class="detail-item-label">Врач / Дата события</span>${escapeHtml(appeal.doctorName || 'Не указан')} &bull; ${escapeHtml(formatDateRu(appeal.eventDate))}</div>
          <div><span class="detail-item-label">Вид помощи и категория</span>${escapeHtml(appeal.careType)} &bull; ${escapeHtml(appeal.category)}</div>
          <div><span class="detail-item-label">Способ ответа / Дата подачи</span>${escapeHtml(appeal.responseMethod)} &bull; ${escapeHtml(formatDateTimeRu(appeal.createdAt))}</div>
        </div>
        <div style="margin-bottom: 10px;">
          <strong style="font-size: 13.5px;">Суть обращения:</strong>
          <div class="appeal-description-box" style="margin-top: 4px;">${escapeHtml(appeal.description)}</div>
        </div>
        <div style="font-size: 13.5px; color: #363938; margin-bottom: 6px;">
          <strong>Требования заявителя:</strong> ${reqsHtml}
        </div>
        <div style="font-size: 13.5px; color: #363938;">
          <strong>Приложенные материалы:</strong> ${filesHtml}
        </div>
      `;

      processStatusSelect.value = appeal.status || 'Зарегистрировано';
      processCommentInput.value = appeal.adminComment || '';
      processModal.classList.add('open');
    }

    function closeProcessModal() {
      processModal.classList.remove('open');
      selectedAppealId = null;
    }

    closeModalBtn.addEventListener('click', closeProcessModal);

    async function loadAppeals() {
      clearDashboardAlert();
      const params = new URLSearchParams();
      const q = admSearchInput.value.trim();
      const status = admStatusFilter.value;
      const category = admCategoryFilter.value;
      if (q) params.set('q', q);
      if (status && status !== 'all') params.set('status', status);
      if (category && category !== 'all') params.set('category', category);

      try {
        const res = await fetch(`/api/admin/appeals?${params.toString()}`);
        if (res.status === 401) {
          showAuthView();
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.success) {
          showDashboardAlert('error', data.message || 'Ошибка при загрузке жалоб.');
          return;
        }
        renderStats(data.stats || {});
        renderAppealsTable(data.appeals || []);
      } catch {
        showDashboardAlert('error', 'Ошибка сети при загрузке жалоб клиентов.');
      }
    }

    async function loadClients() {
      clearDashboardAlert();
      try {
        const res = await fetch('/api/admin/clients');
        if (res.status === 401) {
          showAuthView();
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.success) {
          showDashboardAlert('error', data.message || 'Ошибка при загрузке реестра клиентов.');
          return;
        }
        renderClientsTable(data.clients || []);
      } catch {
        showDashboardAlert('error', 'Ошибка сети при загрузке клиентов.');
      }
    }

    function switchWorkspaceTab(tab) {
      const isAppeals = tab === 'appeals';
      admTabAppealsBtn.classList.toggle('active', isAppeals);
      admTabClientsBtn.classList.toggle('active', !isAppeals);
      admAppealsTab.style.display = isAppeals ? 'block' : 'none';
      admClientsTab.style.display = isAppeals ? 'none' : 'block';
      if (isAppeals) {
        loadAppeals();
      } else {
        loadClients();
      }
    }

    admTabAppealsBtn.addEventListener('click', () => switchWorkspaceTab('appeals'));
    admTabClientsBtn.addEventListener('click', () => switchWorkspaceTab('clients'));

    function showAuthView() {
      authView.style.display = 'block';
      dashboardView.style.display = 'none';
    }

    async function showDashboardView(admin) {
      authView.style.display = 'none';
      dashboardView.style.display = 'block';
      adminDisplayName.textContent = admin.fullName || admin.login || 'Администратор';
      adminDisplayMeta.innerHTML = `
        <span><strong>Логин:</strong> ${escapeHtml(admin.login)}</span>
        <span><strong>Роль:</strong> ${escapeHtml(admin.role === 'admin' ? 'Администратор ОЗПЗ' : admin.role)}</span>
      `;
      await loadAppeals();
    }

    async function checkAdminSession() {
      try {
        const res = await fetch('/api/auth/admin/me');
        const data = await res.json();
        if (res.ok && data.authenticated && data.admin) {
          await showDashboardView(data.admin);
        } else {
          showAuthView();
        }
      } catch {
        showAuthView();
      }
    }

    adminLoginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAuthAlert();

      const login = adminLoginInput.value.trim();
      const password = adminPasswordInput.value;

      if (!login || !password) {
        showAuthAlert('error', 'Введите логин и пароль администратора.');
        return;
      }

      adminLoginSubmitBtn.disabled = true;
      adminLoginSubmitBtn.textContent = 'Вход...';

      try {
        const res = await fetch('/api/auth/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, password })
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          showAuthAlert('error', data.message || 'Ошибка авторизации.');
          return;
        }

        adminLoginForm.reset();
        showToast('Вход администратора выполнен.');
        await showDashboardView(data.admin);
      } catch {
        showAuthAlert('error', 'Ошибка сети при входе в панель администратора.');
      } finally {
        adminLoginSubmitBtn.disabled = false;
        adminLoginSubmitBtn.textContent = 'Войти в панель управления';
      }
    });

    processForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearModalAlert();
      if (!selectedAppealId) return;

      const status = processStatusSelect.value;
      const adminComment = processCommentInput.value.trim();

      saveProcessBtn.disabled = true;
      saveProcessBtn.textContent = 'Сохранение...';

      try {
        const res = await fetch(`/api/admin/appeals/${selectedAppealId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, adminComment })
        });
        if (res.status === 401) {
          closeProcessModal();
          showAuthView();
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.success) {
          showModalAlert('error', data.message || 'Не удалось сохранить изменения.');
          return;
        }

        showToast('Статус обращения обновлён.');
        closeProcessModal();
        await loadAppeals();
      } catch {
        showModalAlert('error', 'Ошибка сети при сохранении решения.');
      } finally {
        saveProcessBtn.disabled = false;
        saveProcessBtn.textContent = 'Сохранить решение';
      }
    });

    adminLogoutBtn.addEventListener('click', async () => {
      await fetch('/api/auth/admin/logout', { method: 'POST' });
      showToast('Вы вышли из панели администратора.');
      showAuthView();
    });

    adminRefreshBtn.addEventListener('click', () => {
      if (admClientsTab.style.display === 'block') {
        loadClients();
      } else {
        loadAppeals();
      }
    });

    admApplyFilterBtn.addEventListener('click', loadAppeals);
    admStatusFilter.addEventListener('change', loadAppeals);
    admCategoryFilter.addEventListener('change', loadAppeals);
    admSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        loadAppeals();
      }
    });

    checkAdminSession();
  });
})();
