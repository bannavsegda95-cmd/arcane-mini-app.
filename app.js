
const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#08090C");
  tg.setBackgroundColor("#08090C");
}

const screens = document.querySelectorAll(".screen");
const tabs = document.querySelectorAll(".nav-item");
let subscriptionUrl = "";

function show(id) {
  screens.forEach(screen => {
    screen.classList.toggle("active", screen.id === id);
  });

  tabs.forEach(tab => {
    tab.classList.toggle("active", tab.dataset.tab === id);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });

  if (id === "connection" || id === "profile") {
    loadAccount();
  }
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    show(button.dataset.tab);
  });
});

function toast(message) {
  const element = document.getElementById("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  setTimeout(() => {
    element.classList.remove("show");
  }, 2500);
}

const user = tg?.initDataUnsafe?.user;

if (user) {
  const username = document.getElementById("username");
  const telegramId = document.getElementById("telegram-id");

  if (username) {
    username.textContent =
      [user.first_name, user.last_name].filter(Boolean).join(" ") ||
      user.username ||
      "Пользователь Telegram";
  }

  if (telegramId) {
    telegramId.textContent = "ID: " + user.id;
  }
}

const deviceElement = document.getElementById("device");

if (deviceElement) {
  const ua = navigator.userAgent;

  deviceElement.textContent =
    /iPhone|iPad|iPod/i.test(ua) ? "Apple" :
    /Android/i.test(ua) ? "Android" :
    "Другое устройство";
}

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
      throw new Error(
        response.status === 404
          ? "Аккаунт пока не найден"
          : "Не удалось загрузить данные"
      );
    }

    const status = data.has_key && !data.blocked
      ? "Подписка активна"
      : "Нет активной подписки";

    document.querySelectorAll("#subscription-status").forEach(el => {
      el.textContent = status;
    });

    const expiry = data.exp
      ? new Date(data.exp * 1000).toLocaleDateString("ru-RU")
      : "—";

    document.querySelectorAll("#subscription-expiry").forEach(el => {
      el.textContent = expiry;
    });

    const keyStatus = document.getElementById("key-status");
    if (keyStatus) {
      keyStatus.textContent = data.has_key ? "Выдан" : "Не выдан";
    }

    subscriptionUrl = data.subscription_url || "";

    const copyButton = document.getElementById("copy-key");
    if (copyButton) {
      copyButton.disabled = !subscriptionUrl;
    }

  } catch (error) {
    console.error(error);
    toast(error.message || "Ошибка загрузки");
  }
}

document.getElementById("copy-key")?.addEventListener("click", async () => {
  if (!subscriptionUrl) return;

  try {
    await navigator.clipboard.writeText(subscriptionUrl);
    toast("Ссылка скопирована");
  } catch {
    toast("Не удалось скопировать ссылку");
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
    button.style.opacity = ".6";

    try {
      const response = await fetch("/api/create-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      toast(error.message || "Ошибка оплаты");
    } finally {
      button.disabled = false;
      button.style.opacity = "1";
    }
  });
});

loadAccount();
