(function () {
  const DRAFT_KEY = 'resoComplaintDraft';

  document.addEventListener('DOMContentLoaded', () => {
    const {
      extractDigits,
      formatPolicy,
      formatPhone,
      attachPhoneMask,
      attachPolicyMask
    } = window.ResoCommon;

    const form = document.getElementById('registerForm');
    if (!form) return;

    const lastNameInput = document.getElementById('regLastName');
    const firstNameInput = document.getElementById('regFirstName');
    const middleNameInput = document.getElementById('regMiddleName');
    const birthDateInput = document.getElementById('regBirthDate');
    const phoneInput = document.getElementById('regPhone');
    const emailInput = document.getElementById('regEmail');
    const omsPolicyInput = document.getElementById('regOmsPolicy');
    const regionInput = document.getElementById('regRegion');
    const addressInput = document.getElementById('regAddress');
    const passwordInput = document.getElementById('regPassword');
    const passwordConfirmInput = document.getElementById('regPasswordConfirm');
    const consentInput = document.getElementById('regConsentPersonalData');

    const alertBox = document.getElementById('registerAlert');
    const submitBtn = document.getElementById('registerSubmitBtn');

    attachPhoneMask(phoneInput);
    attachPolicyMask(omsPolicyInput);

    function showAlert(type, message) {
      alertBox.className = `form-alert visible ${type}`;
      alertBox.textContent = message;
      alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // Заполняем поля из черновика жалобы или query-параметра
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
      }
    } catch {
      // игнорируем
    }

    const params = new URLSearchParams(window.location.search);
    const queryPolicy = params.get('policy');
    if (queryPolicy && !omsPolicyInput.value) {
      omsPolicyInput.value = formatPolicy(queryPolicy);
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.className = 'form-alert';

      const policyDigits = extractDigits(omsPolicyInput.value);
      if (policyDigits.length !== 16) {
        showAlert('error', 'Номер полиса ОМС должен содержать ровно 16 цифр.');
        omsPolicyInput.focus();
        return;
      }

      if (!form.reportValidity()) {
        showAlert('error', 'Заполните все обязательные поля и подтвердите согласие по 152-ФЗ.');
        return;
      }

      const passwordVal = passwordInput ? passwordInput.value : '';
      const passwordConfirmVal = passwordConfirmInput ? passwordConfirmInput.value : '';
      if (passwordInput && passwordVal.length < 6) {
        showAlert('error', 'Пароль для личного кабинета должен содержать не менее 6 символов.');
        passwordInput.focus();
        return;
      }
      if (passwordConfirmInput && passwordVal !== passwordConfirmVal) {
        showAlert('error', 'Пароли не совпадают. Проверьте ввод.');
        passwordConfirmInput.focus();
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Регистрация...';

      const payload = {
        lastName: lastNameInput.value.trim(),
        firstName: firstNameInput.value.trim(),
        middleName: middleNameInput.value.trim(),
        birthDate: birthDateInput.value,
        phone: phoneInput.value.trim(),
        email: emailInput.value.trim(),
        omsPolicy: policyDigits,
        region: regionInput.value,
        registrationAddress: addressInput.value.trim(),
        password: passwordVal,
        consentPersonalData: consentInput.checked
      };

      try {
        const res = await fetch('/api/clients/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          showAlert('error', data.message || 'Не удалось завершить регистрацию.');
          return;
        }

        // Сохраняем данные для автоматического возврата на страницу подачи жалобы
        sessionStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            lastName: payload.lastName,
            firstName: payload.firstName,
            middleName: payload.middleName,
            phone: payload.phone,
            email: payload.email,
            omsPolicy: payload.omsPolicy,
            region: payload.region,
            registrationAddress: payload.registrationAddress,
            justRegistered: true
          })
        );

        showAlert(
          'success',
          'Регистрация успешно завершена! Возвращаем вас на страницу «Подать жалобу»...'
        );

        setTimeout(() => {
          window.location.href = '/';
        }, 1200);
      } catch (_err) {
        showAlert('error', 'Ошибка сети при регистрации. Проверьте запуск сервера и подключение к БД.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Зарегистрироваться';
      }
    });
  });
})();
