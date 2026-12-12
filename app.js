
const tg = window.Telegram?.WebApp;

// TELEGRAM

if (tg) {
  tg.ready();
  tg.expand();

  try {
    tg.setHeaderColor('#F3F1EC');
    tg.setBackgroundColor('#F3F1EC');
  } catch (e) {}
}

// ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ

const screens = [...document.querySelectorAll('.screen')];
const tabs = [...document.querySelectorAll('.nav-item')];

function show(id) {
  const target = document.getElementById(id);

  if (!target || !target.classList.contains('screen')) return;

  screens.forEach(screen => {
    screen.classList.toggle('active', screen.id === id);
  });

  tabs.forEach(tab => {
    tab.classList.toggle('active', tab.dataset.tab === id);
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (id === 'account') {
    loadAccount();
  }
}

document.querySelectorAll('[data-tab]').forEach(element => {
  element.addEventListener('click', event => {
    event.preventDefault();
    show(element.dataset.tab);
  });
});

// ДАННЫЕ TELEGRAM

const u = tg?.initDataUnsafe?.user;

const username = document.getElementById('username');
const telegramId = document.getElementById('telegram-id');
const device = document.getElementById('device');

if (u) {
  const name = [u.first_name, u.last_name]
    .filter(Boolean)
    .join(' ');

  username.textContent =
    name || u.username || 'Пользователь Telegram';

  telegramId.textContent = u.id;
} else {
  username.textContent = 'Пользователь Telegram';
  telegramId.textContent = 'Откройте через Telegram';
}

device.textContent =
  /iPhone|iPad/i.test(navigator.userAgent) ? 'iOS' :
  /Android/i.test(navigator.userAgent) ? 'Android' :
  'Web';

// УВЕДОМЛЕНИЯ

let toastTimer;

function toast(message) {
  const element = document.getElementById('toast');

  if (!element) return;

  element.textContent = message;
  element.classList.add('show');

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove('show');
  }, 3000);
}

// ЛИЧНЫЙ КАБИНЕТ

let subscriptionUrl = '';

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

async function loadAccount() {
  const status = document.getElementById('subscription-status');
  const expiry = document.getElementById('subscription-expiry');
  const keyStatus = document.getElementById('key-status');
  const copyButton = document.getElementById('copy-key');

  if (!u?.id) {
    status.textContent = 'Откройте через Telegram';
    expiry.textContent = '—';
    keyStatus.textContent = 'Нет данных пользователя';
    copyButton.disabled = true;
    return;
  }

  status.textContent = 'Загрузка...';
  expiry.textContent = '—';
  keyStatus.textContent = 'Проверяем доступ...';
  copyButton.disabled = true;
  subscriptionUrl = '';

  try {
    const response = await fetch(
      `/api/account?user_id=${encodeURIComponent(u.id)}`,
      {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      }
    );

    const data = await response.json();

    if (response.status === 404) {
      status.textContent = 'Не зарегистрирована';
      keyStatus.textContent = 'Ключ пока не создан';
      return;
    }

    if (response.status === 409) {
      status.textContent = 'Ожидает активации';
      keyStatus.textContent = 'Подключение пока недоступно';
      return;
    }

    if (!response.ok) {
      throw new Error(data.error || 'Ошибка загрузки');
    }

    const expDate = data.exp ? new Date(data.exp) : null;

    const active = expDate &&
      !Number.isNaN(expDate.getTime()) &&
      expDate.getTime() > Date.now();

    expiry.textContent = formatDate(data.exp);

    if (data.blocked) {
      status.textContent = 'Заблокирована';
    } else if (active) {
      status.textContent = 'Активна';
    } else {
      status.textContent = 'Истекла';
    }

    subscriptionUrl = data.subscription_url || '';

    if (data.has_key && subscriptionUrl) {
      keyStatus.textContent = 'Ключ готов к использованию';
      copyButton.disabled = false;
    } else {
      keyStatus.textContent = 'Ключ пока недоступен';
      copyButton.disabled = true;
    }

  } catch (error) {
    status.textContent = 'Не удалось загрузить';
    keyStatus.textContent = error.message || 'Ошибка соединения';

    toast('Не удалось загрузить личный кабинет');
  }
}

// КОПИРОВАНИЕ ССЫЛКИ

document.getElementById('copy-key').addEventListener('click', async () => {
  if (!subscriptionUrl) {
    toast('Ссылка пока недоступна');
    return;
  }

  try {
    await navigator.clipboard.writeText(subscriptionUrl);
    toast('Ссылка скопирована');
  } catch (error) {
    const field = document.createElement('textarea');

    field.value = subscriptionUrl;
    document.body.appendChild(field);
    field.select();

    const copied = document.execCommand('copy');
    field.remove();

    toast(copied ? 'Ссылка скопирована' : 'Не удалось скопировать');
  }
});

// ОПЛАТА

document.querySelectorAll('[data-plan]').forEach(button => {
  button.addEventListener('click', async () => {
    if (!u?.id) {
      toast('Откройте приложение через Telegram');
      return;
    }

    const days = button.dataset.plan === '6' ? 180 : 365;

    button.disabled = true;
    toast('Создаём ссылку на оплату...');

    try {
      const response = await fetch('/api/create-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id: u.id,
          days
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Ошибка создания платежа');
      }

      if (!data.payment_url) {
        throw new Error('Ссылка на оплату не получена');
      }

      if (tg) {
        tg.openLink(data.payment_url);
      } else {
        window.location.href = data.payment_url;
      }

    } catch (error) {
      toast(error.message || 'Не удалось создать оплату');
    } finally {
      button.disabled = false;
    }
  });
});

// ПЕРВИЧНАЯ ЗАГРУЗКА

if (document.getElementById('account')?.classList.contains('active')) {
  loadAccount();
}
