(function () {
  const BVI_STORAGE_KEY = 'resoBviSettings';

  function showToast(message) {
    const toast = document.getElementById('toastNotice');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3200);
  }

  function extractDigits(value) {
    return String(value || '').replace(/\D/g, '');
  }

  function formatPolicy(value) {
    const digits = extractDigits(value).slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function formatPhone(value) {
    let digits = extractDigits(value);
    if (!digits) return '';
    if (digits.startsWith('8')) {
      digits = '7' + digits.slice(1);
    } else if (!digits.startsWith('7')) {
      digits = '7' + digits;
    }
    digits = digits.slice(0, 11);

    let result = '+7';
    if (digits.length > 1) result += ' (' + digits.slice(1, 4);
    if (digits.length >= 4) result += ')';
    if (digits.length > 4) result += ' ' + digits.slice(4, 7);
    if (digits.length > 7) result += '-' + digits.slice(7, 9);
    if (digits.length > 9) result += '-' + digits.slice(9, 11);
    return result;
  }

  function attachPhoneMask(input) {
    if (!input) return;
    input.addEventListener('input', () => {
      input.value = formatPhone(input.value);
    });
  }

  function attachPolicyMask(input) {
    if (!input) return;
    input.addEventListener('input', () => {
      input.value = formatPolicy(input.value);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    // 1. Панель «Версия для слабовидящих» (.bvi-panel)
    const accessibilityBtn = document.getElementById('accessibilityToggle');
    const bviPanel = document.getElementById('bviPanel');
    const bviCloseBtn = document.getElementById('bviCloseBtn');
    const bviFontDec = document.getElementById('bviFontDec');
    const bviFontInc = document.getElementById('bviFontInc');
    const bviThemeBtns = document.querySelectorAll('[data-bvi-theme]');

    let bviState = { open: false, fontSize: 20, theme: 'default' };
    try {
      const saved = JSON.parse(localStorage.getItem(BVI_STORAGE_KEY) || 'null');
      if (saved) bviState = { ...bviState, ...saved };
    } catch {
      // игнорируем
    }

    function applyBvi() {
      document.body.classList.remove('bvi-active', 'bvi-theme-bw', 'bvi-theme-blue');
      if (bviPanel) bviPanel.classList.toggle('open', bviState.open);

      if (bviState.open) {
        document.body.classList.add('bvi-active');
        document.body.style.setProperty('--bvi-font-size', `${bviState.fontSize}px`);
        if (bviState.theme === 'bw') document.body.classList.add('bvi-theme-bw');
        if (bviState.theme === 'blue') document.body.classList.add('bvi-theme-blue');
      } else {
        document.body.style.removeProperty('--bvi-font-size');
      }

      bviThemeBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-bvi-theme') === bviState.theme);
      });
      localStorage.setItem(BVI_STORAGE_KEY, JSON.stringify(bviState));
    }

    applyBvi();

    if (accessibilityBtn) {
      accessibilityBtn.addEventListener('click', () => {
        bviState.open = !bviState.open;
        applyBvi();
      });
    }
    if (bviCloseBtn) {
      bviCloseBtn.addEventListener('click', () => {
        bviState.open = false;
        bviState.theme = 'default';
        applyBvi();
      });
    }
    if (bviFontDec) {
      bviFontDec.addEventListener('click', () => {
        bviState.fontSize = Math.max(16, bviState.fontSize - 2);
        applyBvi();
      });
    }
    if (bviFontInc) {
      bviFontInc.addEventListener('click', () => {
        bviState.fontSize = Math.min(26, bviState.fontSize + 2);
        applyBvi();
      });
    }
    bviThemeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        bviState.theme = btn.getAttribute('data-bvi-theme') || 'default';
        applyBvi();
      });
    });

    // 2. Выдвижной поиск по сайту (.top-search-panel)
    const searchToggleBtn = document.getElementById('searchToggleBtn');
    const topSearchPanel = document.getElementById('topSearchPanel');
    const topSearchForm = document.getElementById('topSearchForm');
    const topSearchInput = document.getElementById('topSearchInput');

    if (searchToggleBtn && topSearchPanel) {
      searchToggleBtn.addEventListener('click', () => {
        const isOpen = topSearchPanel.classList.toggle('open');
        searchToggleBtn.classList.toggle('active', isOpen);
        if (isOpen && topSearchInput) topSearchInput.focus();
      });
    }
    if (topSearchForm) {
      topSearchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = topSearchInput ? topSearchInput.value.trim() : '';
        showToast(
          q
            ? `Поиск «${q}» доступен на основном сайте pk.reso-med.com. Текущая страница — «Подать жалобу».`
            : 'Введите поисковый запрос.'
        );
      });
    }

    // 3. Выпадающие меню «Пермский край», «О компании» и «Гамбургер»
    const hamburgerBtn = document.getElementById('hamburgerToggle');
    const megaDrawer = document.getElementById('megaDrawer');
    const regionToggle = document.getElementById('regionDropdownToggle');
    const regionSubmenu = document.getElementById('regionSubmenu');
    const aboutToggle = document.getElementById('aboutDropdownToggle');
    const aboutSubmenu = document.getElementById('aboutSubmenu');

    function closeAllDropdowns() {
      if (megaDrawer) megaDrawer.classList.remove('open');
      if (hamburgerBtn) {
        hamburgerBtn.classList.remove('open');
        hamburgerBtn.setAttribute('aria-expanded', 'false');
      }
      if (regionSubmenu) regionSubmenu.classList.remove('open');
      if (aboutSubmenu) aboutSubmenu.classList.remove('open');
    }

    if (hamburgerBtn && megaDrawer) {
      hamburgerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !megaDrawer.classList.contains('open');
        closeAllDropdowns();
        if (willOpen) {
          megaDrawer.classList.add('open');
          hamburgerBtn.classList.add('open');
          hamburgerBtn.setAttribute('aria-expanded', 'true');
        }
      });
    }

    if (regionToggle && regionSubmenu) {
      regionToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const willOpen = !regionSubmenu.classList.contains('open');
        closeAllDropdowns();
        if (willOpen) regionSubmenu.classList.add('open');
      });
    }

    if (aboutToggle && aboutSubmenu) {
      aboutToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const willOpen = !aboutSubmenu.classList.contains('open');
        closeAllDropdowns();
        if (willOpen) aboutSubmenu.classList.add('open');
      });
    }

    document.addEventListener('click', (e) => {
      if (
        (!megaDrawer || !megaDrawer.contains(e.target)) &&
        (!regionSubmenu || !regionSubmenu.contains(e.target)) &&
        (!aboutSubmenu || !aboutSubmenu.contains(e.target))
      ) {
        closeAllDropdowns();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllDropdowns();
    });

    // 4. Плавающий чат-бот помощник
    const chatbotBtn = document.getElementById('chatbotToggleBtn');
    const chatbotPanel = document.getElementById('chatbotPanel');
    const chatbotCloseBtn = document.getElementById('chatbotCloseBtn');

    if (chatbotBtn && chatbotPanel) {
      chatbotBtn.addEventListener('click', () => {
        chatbotPanel.classList.toggle('open');
      });
    }
    if (chatbotCloseBtn && chatbotPanel) {
      chatbotCloseBtn.addEventListener('click', () => {
        chatbotPanel.classList.remove('open');
      });
    }

    // Визуальные ссылки разделов основного портала
    document.querySelectorAll('[data-mock-link]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const title = el.getAttribute('data-mock-link') || 'Раздел';
        showToast(
          `Раздел «${title}» доступен на основном портале pk.reso-med.com.`
        );
      });
    });
  });

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateRu(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('ru-RU');
  }

  function formatDateTimeRu(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case 'Зарегистрировано':
        return 'status-badge status-registered';
      case 'В работе':
        return 'status-badge status-progress';
      case 'На экспертизе':
        return 'status-badge status-review';
      case 'Требует уточнения':
        return 'status-badge status-clarify';
      case 'Рассмотрено':
        return 'status-badge status-resolved';
      case 'Отклонено':
        return 'status-badge status-rejected';
      default:
        return 'status-badge status-registered';
    }
  }

  window.ResoCommon = {
    showToast,
    extractDigits,
    formatPolicy,
    formatPhone,
    attachPhoneMask,
    attachPolicyMask,
    escapeHtml,
    formatDateRu,
    formatDateTimeRu,
    getStatusBadgeClass
  };
})();
