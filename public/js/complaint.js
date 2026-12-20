(function () {
  const DRAFT_KEY = 'resoComplaintDraft';
  const MAX_FILES = 5;
  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.docx'];

  document.addEventListener('DOMContentLoaded', () => {
    const {
      extractDigits,
      formatPolicy,
      formatPhone,
      attachPhoneMask,
      attachPolicyMask,
      showToast
    } = window.ResoCommon;

    const form = document.getElementById('complaintForm');
    if (!form) return;

    const lastNameInput = document.getElementById('lastName');
    const firstNameInput = document.getElementById('firstName');
    const middleNameInput = document.getElementById('middleName');
    const phoneInput = document.getElementById('phone');
    const emailInput = document.getElementById('email');
    const omsPolicyInput = document.getElementById('omsPolicy');
    const regionInput = document.getElementById('region');
    const addressInput = document.getElementById('registrationAddress');

    const policyStatusBanner = document.getElementById('policyStatusBanner');
    const formAlert = document.getElementById('formAlert');
    const submitBtn = document.getElementById('submitAppealBtn');
    const resetBtn = document.getElementById('resetFormBtn');

    const uploadDropzone = document.getElementById('uploadDropzone');
    const attachmentsInput = document.getElementById('attachmentsInput');
    const fileListEl = document.getElementById('fileList');

    const unregisteredModal = document.getElementById('unregisteredModal');
    const goToRegisterBtn = document.getElementById('goToRegisterBtn');
    const closeUnregisteredModalBtn = document.getElementById('closeUnregisteredModalBtn');

    const successModal = document.getElementById('successModal');
    const successModalBody = document.getElementById('successModalBody');
    const closeSuccessModalBtn = document.getElementById('closeSuccessModalBtn');

    attachPhoneMask(phoneInput);
    attachPolicyMask(omsPolicyInput);

    let attachedFiles = [];
    let verifiedPolicy = null;
    let lastCheckedPolicy = null;
    let checkInProgress = false;
    let isSubmittedRedirecting = false;
    let successRedirectTimer = null;

    function showFormAlert(type, message) {
      formAlert.className = `form-alert visible ${type}`;
      formAlert.textContent = message;
      formAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function clearFormAlert() {
      formAlert.className = 'form-alert';
      formAlert.textContent = '';
    }

    function setPolicyBanner(state, html) {
      if (!state) {
        policyStatusBanner.className = 'policy-status-banner';
        policyStatusBanner.innerHTML = '';
        return;
      }
      policyStatusBanner.className = `policy-status-banner visible ${state}`;
      policyStatusBanner.innerHTML = html;
    }

    function saveDraft() {
      const draft = {
        lastName: lastNameInput.value.trim(),
        firstName: firstNameInput.value.trim(),
        middleName: middleNameInput.value.trim(),
        phone: phoneInput.value.trim(),
        email: emailInput.value.trim(),
        omsPolicy: extractDigits(omsPolicyInput.value),
        region: regionInput.value,
        registrationAddress: addressInput.value.trim()
      };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    }

    function redirectToRegistration() {
      saveDraft();
      const digits = extractDigits(omsPolicyInput.value);
      const query = digits ? `?policy=${encodeURIComponent(digits)}` : '';
      window.location.href = `/register.html${query}`;
    }

    function openUnregisteredModal() {
      unregisteredModal.classList.add('open');
    }

    function closeUnregisteredModal() {
      unregisteredModal.classList.remove('open');
    }

    function areFirstSixFieldsReady() {
      const hasLastName = lastNameInput.value.trim().length > 0;
      const hasFirstName = firstNameInput.value.trim().length > 0;
      const phoneDigits = extractDigits(phoneInput.value);
      const hasPhone = phoneDigits.length >= 10;
      const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value.trim());
      const policyDigits = extractDigits(omsPolicyInput.value);
      return hasLastName && hasFirstName && hasPhone && hasEmail && policyDigits.length === 16;
    }

    async function verifyPolicyWithServer({ force = false, openModalIfMissing = true } = {}) {
      const policyDigits = extractDigits(omsPolicyInput.value);

      if (policyDigits.length !== 16) {
        verifiedPolicy = null;
        omsPolicyInput.classList.remove('is-valid', 'is-invalid');
        setPolicyBanner(null, '');
        return { registered: false, incomplete: true };
      }

      if (!force && lastCheckedPolicy === policyDigits && verifiedPolicy === policyDigits) {
        return { registered: true };
      }

      if (checkInProgress) return null;
      checkInProgress = true;
      setPolicyBanner('checking', '<span>Проверяем полис ОМС в базе клиентов СМК «РЕСО-мед»...</span>');

      try {
        const res = await fetch(`/api/clients/check?policy=${encodeURIComponent(policyDigits)}`);
        const data = await res.json();
        lastCheckedPolicy = policyDigits;

        if (!res.ok) {
          verifiedPolicy = null;
          omsPolicyInput.classList.add('is-invalid');
          omsPolicyInput.classList.remove('is-valid');
          setPolicyBanner('error', `<span>${data.message || 'Ошибка проверки полиса ОМС'}</span>`);
          return { registered: false };
        }

        if (data.registered) {
          verifiedPolicy = policyDigits;
          omsPolicyInput.classList.add('is-valid');
          omsPolicyInput.classList.remove('is-invalid');

          const clientName = [data.client.lastName, data.client.firstName, data.client.middleName]
            .filter(Boolean)
            .join(' ');
          setPolicyBanner(
            'verified',
            `<span><strong>✓ Полис ОМС подтверждён.</strong> Застрахованный: ${clientName}.</span>`
          );

          if (!regionInput.value && data.client.region) regionInput.value = data.client.region;
          if (!addressInput.value && data.client.registrationAddress) {
            addressInput.value = data.client.registrationAddress;
          }
          return { registered: true };
        }

        verifiedPolicy = null;
        omsPolicyInput.classList.add('is-invalid');
        omsPolicyInput.classList.remove('is-valid');
        setPolicyBanner(
          'unregistered',
          `<span><strong>Вы не зарегистрированы в нашей страховой компании.</strong> Для подачи жалобы необходимо пройти регистрацию.</span>
           <button type="button" class="btn btn-primary btn-sm" id="bannerRegisterBtn">Зарегистрироваться</button>`
        );

        const bannerRegBtn = document.getElementById('bannerRegisterBtn');
        if (bannerRegBtn) bannerRegBtn.addEventListener('click', redirectToRegistration);

        if (openModalIfMissing) openUnregisteredModal();
        return { registered: false };
      } catch (_err) {
        setPolicyBanner(
          'error',
          '<span>Не удалось связаться с сервером для проверки полиса ОМС. Проверьте подключение к БД.</span>'
        );
        return null;
      } finally {
        checkInProgress = false;
      }
    }

    omsPolicyInput.addEventListener('input', () => {
      verifiedPolicy = null;
      lastCheckedPolicy = null;
      const digits = extractDigits(omsPolicyInput.value);
      if (digits.length === 16 && areFirstSixFieldsReady()) {
        verifyPolicyWithServer({ openModalIfMissing: true });
      } else if (digits.length < 16) {
        omsPolicyInput.classList.remove('is-valid', 'is-invalid');
        setPolicyBanner(null, '');
      }
    });

    omsPolicyInput.addEventListener('blur', () => {
      const digits = extractDigits(omsPolicyInput.value);
      if (digits.length > 0 && digits.length < 16) {
        setPolicyBanner('error', '<span>Номер полиса ОМС должен содержать ровно 16 цифр.</span>');
        omsPolicyInput.classList.add('is-invalid');
        return;
      }
      if (digits.length === 16 && areFirstSixFieldsReady() && verifiedPolicy !== digits) {
        verifyPolicyWithServer({ openModalIfMissing: true });
      }
    });

    [lastNameInput, firstNameInput, middleNameInput, phoneInput, emailInput].forEach((field) => {
      field.addEventListener('blur', () => {
        if (areFirstSixFieldsReady() && verifiedPolicy !== extractDigits(omsPolicyInput.value)) {
          verifyPolicyWithServer({ openModalIfMissing: true });
        }
      });
    });

    try {
      const rawDraft = sessionStorage.getItem(DRAFT_KEY);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft);
        if (draft.lastName) lastNameInput.value = draft.lastName;
        if (draft.firstName) firstNameInput.value = draft.firstName;
        if (draft.middleName) middleNameInput.value = draft.middleName;
        if (draft.phone) phoneInput.value = formatPhone(draft.phone);
        if (draft.email) emailInput.value = draft.email;
        if (draft.omsPolicy) omsPolicyInput.value = formatPolicy(draft.omsPolicy);
        if (draft.region) regionInput.value = draft.region;
        if (draft.registrationAddress) addressInput.value = draft.registrationAddress;

        if (draft.justRegistered) {
          delete draft.justRegistered;
          sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
          showFormAlert(
            'success',
            'Регистрация клиента успешно выполнена! Продолжите заполнение формы и нажмите «Отправить обращение».'
          );
        }

        if (areFirstSixFieldsReady()) {
          verifyPolicyWithServer({ force: true, openModalIfMissing: false });
        }
      } else {
        fetch('/api/auth/client/me')
          .then((r) => r.json())
          .then((me) => {
            if (me && me.authenticated && me.client) {
              const c = me.client;
              if (!lastNameInput.value && c.lastName) lastNameInput.value = c.lastName;
              if (!firstNameInput.value && c.firstName) firstNameInput.value = c.firstName;
              if (!middleNameInput.value && c.middleName) middleNameInput.value = c.middleName;
              if (!phoneInput.value && c.phone) phoneInput.value = formatPhone(c.phone);
              if (!emailInput.value && c.email) emailInput.value = c.email;
              if (!omsPolicyInput.value && c.omsPolicy) omsPolicyInput.value = formatPolicy(c.omsPolicy);
              if (!regionInput.value && c.region) regionInput.value = c.region;
              if (!addressInput.value && c.registrationAddress) {
                addressInput.value = c.registrationAddress;
              }
              if (areFirstSixFieldsReady()) {
                verifyPolicyWithServer({ force: true, openModalIfMissing: false });
              }
            }
          })
          .catch(() => {});
      }
    } catch {
      // игнорируем повреждённый черновик
    }

    function formatFileSize(bytes) {
      if (bytes < 1024) return `${bytes} Б`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
      return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
    }

    function renderFileList() {
      fileListEl.innerHTML = '';
      attachedFiles.forEach((file, index) => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
          <span>${file.name} <small style="color:#777;">(${formatFileSize(file.size)})</small></span>
          <button type="button" class="file-remove-btn" aria-label="Удалить файл">&times;</button>
        `;
        item.querySelector('.file-remove-btn').addEventListener('click', () => {
          attachedFiles.splice(index, 1);
          renderFileList();
        });
        fileListEl.appendChild(item);
      });
    }

    function addFiles(files) {
      for (const file of Array.from(files)) {
        if (attachedFiles.length >= MAX_FILES) {
          showToast(`Можно прикрепить не более ${MAX_FILES} файлов.`);
          break;
        }
        const dotIdx = file.name.lastIndexOf('.');
        const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
          showToast(`Файл "${file.name}" имеет недопустимый формат.`);
          continue;
        }
        if (file.size > MAX_FILE_SIZE) {
          showToast(`Файл "${file.name}" превышает лимит 10 МБ.`);
          continue;
        }
        attachedFiles.push(file);
      }
      renderFileList();
    }

    uploadDropzone.addEventListener('click', () => attachmentsInput.click());
    uploadDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        attachmentsInput.click();
      }
    });

    attachmentsInput.addEventListener('change', () => {
      addFiles(attachmentsInput.files);
      attachmentsInput.value = '';
    });

    uploadDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadDropzone.classList.add('drag-over');
    });

    uploadDropzone.addEventListener('dragleave', () => {
      uploadDropzone.classList.remove('drag-over');
    });

    uploadDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadDropzone.classList.remove('drag-over');
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });

    goToRegisterBtn.addEventListener('click', redirectToRegistration);
    closeUnregisteredModalBtn.addEventListener('click', () => {
      closeUnregisteredModal();
      omsPolicyInput.focus();
    });

    function redirectToHome() {
      if (successRedirectTimer) {
        clearTimeout(successRedirectTimer);
        successRedirectTimer = null;
      }
      window.location.replace('/');
    }

    closeSuccessModalBtn.addEventListener('click', redirectToHome);

    const statusModal = document.getElementById('statusModal');
    const openStatusModalBtn = document.getElementById('openStatusModalBtn');
    const chatbotStatusBtn = document.getElementById('chatbotStatusBtn');
    const closeStatusModalBtn = document.getElementById('closeStatusModalBtn');
    const statusCheckForm = document.getElementById('statusCheckForm');
    const statusAppealNumber = document.getElementById('statusAppealNumber');
    const statusOmsPolicy = document.getElementById('statusOmsPolicy');
    const statusResultBox = document.getElementById('statusResultBox');

    attachPolicyMask(statusOmsPolicy);

    function openStatusModal() {
      if (!statusModal) return;
      if (statusResultBox) {
        statusResultBox.className = 'status-result-box';
        statusResultBox.innerHTML = '';
      }
      statusModal.classList.add('open');
      if (statusAppealNumber) statusAppealNumber.focus();
    }

    if (openStatusModalBtn) openStatusModalBtn.addEventListener('click', openStatusModal);
    if (chatbotStatusBtn) {
      chatbotStatusBtn.addEventListener('click', () => {
        const panel = document.getElementById('chatbotPanel');
        if (panel) panel.classList.remove('open');
        openStatusModal();
      });
    }
    if (closeStatusModalBtn) {
      closeStatusModalBtn.addEventListener('click', () => statusModal.classList.remove('open'));
    }

    if (statusCheckForm) {
      statusCheckForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const number = statusAppealNumber.value.trim().toUpperCase();
        const policyDigits = extractDigits(statusOmsPolicy.value);

        if (!number || policyDigits.length !== 16) {
          statusResultBox.className = 'status-result-box visible err';
          statusResultBox.textContent = 'Введите номер обращения и 16 цифр полиса ОМС.';
          return;
        }

        statusResultBox.className = 'status-result-box visible ok';
        statusResultBox.textContent = 'Выполняем поиск в базе данных...';

        try {
          const res = await fetch(
            `/api/appeals/status?number=${encodeURIComponent(number)}&policy=${encodeURIComponent(policyDigits)}`
          );
          const data = await res.json();
          if (!res.ok || !data.found) {
            statusResultBox.className = 'status-result-box visible err';
            statusResultBox.textContent = data.message || 'Обращение не найдено.';
            return;
          }

          const a = data.appeal;
          const { escapeHtml } = window.ResoCommon;
          statusResultBox.className = 'status-result-box visible ok';
          statusResultBox.innerHTML = `
            <strong>Обращение ${escapeHtml(a.appealNumber)}</strong><br/>
            <strong>Статус:</strong> ${escapeHtml(a.status)}<br/>
            <strong>Организация:</strong> ${escapeHtml(a.medicalOrg)}<br/>
            <strong>Категория:</strong> ${escapeHtml(a.category)}
            ${a.adminComment ? `<br/><strong>Ответ специалиста:</strong> ${escapeHtml(a.adminComment)}` : ''}
          `;
        } catch {
          statusResultBox.className = 'status-result-box visible err';
          statusResultBox.textContent = 'Не удалось подключиться к серверу.';
        }
      });
    }

    resetBtn.addEventListener('click', () => {
      form.reset();
      attachedFiles = [];
      renderFileList();
      verifiedPolicy = null;
      lastCheckedPolicy = null;
      omsPolicyInput.classList.remove('is-valid', 'is-invalid');
      setPolicyBanner(null, '');
      clearFormAlert();
      sessionStorage.removeItem(DRAFT_KEY);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isSubmittedRedirecting) return;
      clearFormAlert();

      const policyDigits = extractDigits(omsPolicyInput.value);
      if (policyDigits.length !== 16) {
        showFormAlert('error', 'Укажите корректный 16-значный номер полиса ОМС.');
        omsPolicyInput.focus();
        return;
      }

      if (!form.reportValidity()) {
        showFormAlert('error', 'Заполните все обязательные поля, отмеченные звёздочкой (*).');
        return;
      }

      const checkResult = await verifyPolicyWithServer({
        force: verifiedPolicy !== policyDigits,
        openModalIfMissing: true
      });

      if (!checkResult || !checkResult.registered) return;

      const formData = new FormData();
      formData.append('lastName', lastNameInput.value.trim());
      formData.append('firstName', firstNameInput.value.trim());
      formData.append('middleName', middleNameInput.value.trim());
      formData.append('phone', phoneInput.value.trim());
      formData.append('email', emailInput.value.trim());
      formData.append('omsPolicy', policyDigits);
      formData.append('region', regionInput.value);
      formData.append('registrationAddress', addressInput.value.trim());
      formData.append('medicalOrg', document.getElementById('medicalOrg').value.trim());
      formData.append('doctorName', document.getElementById('doctorName').value.trim());
      formData.append('eventDate', document.getElementById('eventDate').value);
      formData.append('careType', document.getElementById('careType').value);
      formData.append('category', document.getElementById('category').value);
      formData.append('description', document.getElementById('description').value.trim());

      const selectedRequirements = Array.from(
        form.querySelectorAll('input[name="requirements"]:checked')
      ).map((el) => el.value);
      formData.append('requirements', JSON.stringify(selectedRequirements));

      const responseMethod = form.querySelector('input[name="responseMethod"]:checked');
      formData.append(
        'responseMethod',
        responseMethod ? responseMethod.value : 'На электронную почту'
      );

      formData.append(
        'consentPersonalData',
        document.getElementById('consentPersonalData').checked ? 'true' : 'false'
      );
      formData.append(
        'consentTruthfulness',
        document.getElementById('consentTruthfulness').checked ? 'true' : 'false'
      );

      attachedFiles.forEach((file) => formData.append('attachments', file));

      submitBtn.disabled = true;
      submitBtn.textContent = 'Отправка...';

      try {
        const res = await fetch('/api/appeals', { method: 'POST', body: formData });
        const data = await res.json();

        if (res.status === 403 && data.registered === false) {
          openUnregisteredModal();
          return;
        }

        if (!res.ok || !data.success) {
          showFormAlert('error', data.message || 'Не удалось сохранить обращение.');
          return;
        }

        isSubmittedRedirecting = true;
        form.reset();
        attachedFiles = [];
        renderFileList();
        verifiedPolicy = null;
        lastCheckedPolicy = null;
        omsPolicyInput.classList.remove('is-valid', 'is-invalid');
        setPolicyBanner(null, '');
        sessionStorage.removeItem(DRAFT_KEY);

        successModalBody.innerHTML = `
          <p style="margin-top:0;">${data.message}</p>
          <p><strong>Номер обращения:</strong> ${data.appealNumber}<br />
          <strong>Статус:</strong> ${data.status}</p>
          <p style="margin-bottom:0;font-size:13.5px;color:#777;">Форма очищена. Переход на главную страницу через 3 секунды...</p>
        `;
        successModal.classList.add('open');
        successRedirectTimer = setTimeout(redirectToHome, 3000);
      } catch (_err) {
        showFormAlert('error', 'Ошибка сети при отправке обращения. Попробуйте ещё раз.');
      } finally {
        if (!isSubmittedRedirecting) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Отправить обращение';
        }
      }
    });
  });
})();
