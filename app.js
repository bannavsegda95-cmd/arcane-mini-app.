const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#090909");
  tg.setBackgroundColor("#090909");
}

const user = tg?.initDataUnsafe?.user || {};
let subscriptionUrl = "";

const $ = (id) => document.getElementById(id);

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => toast.classList.remove("show"), 2600);
}

function switchTab(tab) {
  document.querySelectorAll(".screen").forEach(screen => {
    screen.classList.remove("active");
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });

  const screen = $(`${tab}-screen`);
  if (screen) screen.classList.add("active");

  if (tab === "connection") loadAccount();
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    switchTab(button.dataset.tab);
  });
});

function setupProfile() {
  const firstName = user.first_name || "";
  const lastName = user.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim() || "Пользователь";
  const username = user.username ? `@${user.username}` : "Не указан";

  $("username").textContent = fullName;
  $("profile-username").textContent = username;
  $("telegram-id").textContent = user.id || "—";
}

function formatDate(value) {
  if (!value) return "Не указано";

  let date;

  if (typeof value === "number") {
    date = new Date(value > 10000000000 ? value : value * 1000);
  } else {
    date = new Date(value);
  }

  if (Number.isNaN(date.getTime())) return "Не указано";

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

async function loadAccount() {
  if (!user.id) {
    $("connection-status").textContent = "Открой через Telegram";
    $("key-status").textContent = "Недоступно";
    return;
  }

  $("connection-status").textContent = "Загрузка...";

  try {
    const response = await fetch(
      `/api/account?user_id=${encodeURIComponent(user.id)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Не удалось загрузить аккаунт");
    }

    subscriptionUrl = data.subscription_url || "";

    if (data.blocked) {
      $("connection-status").textContent = "Заблокирована";
      $("connection-indicator").style.background = "#a34b42";
    } else if (data.has_key) {
      $("connection-status").textContent = "Активна";
      $("connection-indicator").style.background = "#c9a45e";
    } else {
      $("connection-status").textContent = "Не подключена";
      $("connection-indicator").style.background = "#858078";
    }

    $("connection-expiry").textContent = formatDate(data.exp);
    $("key-status").textContent = data.has_key ? "Доступен" : "Отсутствует";

  } catch (error) {
    console.error("Account error:", error);
    $("connection-status").textContent = "Ошибка загрузки";
    $("key-status").textContent = "Попробуй позже";
    showToast("Не удалось загрузить данные");
  }
}

$("copy-key").addEventListener("click", async () => {
  if (!subscriptionUrl) {
    showToast("Ключ пока недоступен");
    return;
  }

  try {
    await navigator.clipboard.writeText(subscriptionUrl);
    showToast("Ключ скопирован");
  } catch {
    const field = document.createElement("textarea");
    field.value = subscriptionUrl;
    document.body.appendChild(field);
    field.select();
    document.execCommand("copy");
    field.remove();
    showToast("Ключ скопирован");
  }
});

document.querySelectorAll("[data-plan]").forEach(button => {
  button.addEventListener("click", async () => {
    const days = Number(button.dataset.plan);

    if (![180, 365].includes(days)) return;

    const originalText = button.innerHTML;
    button.disabled = true;
    button.textContent = "Создание платежа...";

    try {
      if (!user.id) {
        throw new Error("Открой приложение через Telegram");
      }

      const response = await fetch("/api/create-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          user_id: user.id,
          days
        })
      });

      const data = await response.json();

      if (!response.ok || !data.payment_url) {
        throw new Error(data.error || "Не удалось создать платёж");
      }

      if (tg) {
        tg.openLink(data.payment_url);
      } else {
        window.location.href = data.payment_url;
      }

    } catch (error) {
      console.error("Payment error:", error);
      showToast(error.message || "Ошибка создания платежа");
    } finally {
      button.disabled = false;
      button.innerHTML = originalText;
    }
  });
});

setupProfile();
loadAccount();