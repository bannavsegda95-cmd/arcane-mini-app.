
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
}

tabs.forEach(x => x.onclick = () => show(x.dataset.tab));

document.querySelectorAll('[data-go]').forEach(x => {
  x.onclick = () => show(x.dataset.go);
});

const u = tg?.initDataUnsafe?.user;

if (u) {
  document.getElementById('username').textContent =
    [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Пользователь Telegram';
}

document.getElementById('device').textContent =
  /iPhone|iPad/i.test(navigator.userAgent) ? 'iOS' :
  /Android/i.test(navigator.userAgent) ? 'Android' : 'Web';

let timer;

function toast(s) {
  const t = document.getElementById('toast');
  t.textContent = s;
  t.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('show'), 3000);
}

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

const SUPPORT_USERNAME = '';

document.getElementById('supportbtn').onclick = () => {
  SUPPORT_USERNAME
    ? tg?.openTelegramLink('https://t.me/' + SUPPORT_USERNAME)
    : toast('Ссылку поддержки добавим перед запуском.');
};
