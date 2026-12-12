
const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();

  try {
    tg.setHeaderColor('#09090b');
    tg.setBackgroundColor('#09090b');
  } catch (e) {}
}

const screens = [...document.querySelectorAll('.screen')];
const tabs = [...document.querySelectorAll('.tab')];

function show(id) {
  screens.forEach(x => x.classList.toggle('active', x.id === id));
  tabs.forEach(x => x.classList.toggle('active', x.dataset.tab === id));
  window.scrollTo(0, 0);

  if (id === 'account') {
    loadAccount();
  }
}

tabs.forEach(x => {
  x.onclick = () => show(x.dataset.tab);
});

document.querySelectorAll('[data-go]').forEach(x => {
  x.onclick = () => show(x.dataset.go);
});

const u = tg?.initDataUnsafe?.user;

if (u) {
  const name = [u.first_name, u.last_name]
    .filter(Boolean)
    .join(' ');

  document.getElementById('username').textContent =
    name || u.username || 'Пользователь Telegram';

  document.getElementById('telegram-id').textContent = u.id;
}

document.getElementById('device').textContent =
  /iPhone|iPad/i.test(navigator.userAgent) ? 'iOS' :
  /Android/i.test(navigator.userAgent) ? 'Android' : 'Web';

let timer;

function toast(s) {
  const t = document.getElementById('toast');
  if (!t) return;

  t.textContent = s;
  t.classList.add('show');

  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ЛИЧНЫЙ КАБИНЕТ

let subscriptionUrl = '';
let accountLoaded = false;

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

  try {
    const response = await fetch(
  `https://arcane-mini-app.vercel.app/api/account?user_id=${encodeURIComponent(u.id)}`,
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
      expiry.textContent = '—';
      subscriptionUrl = '';
      return;
    }

    if (response.status === 409) {
      status.textContent = 'Ожидает активации';
      keyStatus.textContent = 'Подключение пока недоступно';
      subscriptionUrl = '';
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

    accountLoaded = true;

  } catch (error) {
    status.textContent = 'Не удалось загрузить';
    keyStatus.textContent = error.message || 'Ошибка соединения';
    toast('Не удалось загрузить личный кабинет');
  }
}

// КОПИРОВАНИЕ ССЫЛКИ

document.getElementById('copy-key').onclick = async () => {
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
};

// ОПЛАТА

document.querySelectorAll('[data-plan]').forEach(button => {
  button.onclick = async () => {
    const userId = u?.id;

    if (!userId) {
      toast('Откройте приложение через Telegram.');
      return;
    }

    button.disabled = true;
    toast('Создаём ссылку на оплату...');

    try {
      const response = await fetch('/api/create-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id: userId,
          days: button.dataset.plan.includes('6') ? 180 : 365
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
  };
});

// ПОДДЕРЖКА

const SUPPORT_USERNAME = '';

document.getElementById('supportbtn').onclick = () => {
  SUPPORT_USERNAME
    ? tg?.openTelegramLink('https://t.me/' + SUPPORT_USERNAME)
    : toast('Ссылку поддержки добавим перед запуском.');
};

// Первичная загрузка, если кабинет открыт первым
if (document.getElementById('account')?.classList.contains('active')) {
  loadAccount();
}
