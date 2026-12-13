
const tg = window.Telegram?.WebApp;
const user = tg?.initDataUnsafe?.user;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#0B0B0D");
  tg.setBackgroundColor("#0B0B0D");
}

const screens = document.querySelectorAll(".screen");
const tabs = document.querySelectorAll(".nav-item");
let subscriptionUrl = "";

function show(id) {
  screens.forEach(s => s.classList.toggle("active", s.id === id));
  tabs.forEach(t => t.classList.toggle("active", t.dataset.tab === id));
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (id === "connection") loadAccount();
}

document.querySelectorAll("[data-tab]").forEach(el => {
  el.addEventListener("click", () => show(el.dataset.tab));
});

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2500);
}

if (user) {
  document.getElementById("username").textContent =
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    user.username || "Пользователь Telegram";

  document.getElementById("telegram-id").textContent = user.id;
}

const ua = navigator.userAgent;
document.getElementById("device").textContent =
  /iPhone|iPad|iPod/i.test(ua) ? "Apple" :
  /Android/i.test(ua) ? "Android" : "Другое устройство";

async function loadAccount() {
  if (!user?.id) {
    toast("Откройте приложение через Telegram");
    return;
  }

  try {
    const response = await fetch(
      `/api/account?user_id=${encodeURIComponent(user.id)}`
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(response.status === 404
        ? "Аккаунт не найден"
        : "Не удалось загрузить данные");
    }

    document.getElementById("connection-status").textContent =
      data.has_key && !data.blocked
        ? "Подписка активна"
        : "Нет активной подписки";

    document.getElementById("connection-expiry").textContent =
      data.exp
        ? new Date(data.exp * 1000).toLocaleDateString("ru-RU")
        : "—";

    document.getElementById("key-status").textContent =
      data.has_key ? "Выдан" : "Не выдан";

    subscriptionUrl = data.subscription_url || "";
    document.getElementById("copy-key").disabled = !subscriptionUrl;

  } catch (error) {
    toast(error.message || "Ошибка загрузки");
  }
}

document.getElementById("copy-key").addEventListener("click", async () => {
  if (!subscriptionUrl) return;

  try {
    await navigator.clipboard.writeText(subscriptionUrl);
    toast("Ссылка скопирована");
  } catch {
    toast("Не удалось скопировать");
  }
});

document.querySelectorAll("[data-plan]").forEach(button => {
  button.addEventListener("click", async () => {
    if (!user?.id) {
      toast("Откройте приложение через Telegram");
      return;
    }

    const days = button.dataset.plan === "6" ? 180 : 365;
    button.disabled = true;

    try {
      const response = await fetch("/api/create-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: user.id, days })
      });

      const data = await response.json();

      if (!response.ok || !data.payment_url) {
        throw new Error(data.error || "Не удалось создать платёж");
      }

      if (tg) tg.openLink(data.payment_url);
      else window.location.href = data.payment_url;

    } catch (error) {
      toast(error.message || "Ошибка оплаты");
    } finally {
      button.disabled = false;
    }
  });
});

loadAccount();
