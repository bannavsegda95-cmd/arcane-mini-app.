
const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#090909");
  tg.setBackgroundColor("#090909");
}

const user = tg?.initDataUnsafe?.user || {};
let subscriptionUrl = "";
let contestLoaded = false;
let contestLoading = false;
let contestTimerInterval = null;

const $ = (id) => document.getElementById(id);

// Дата окончания: 13 февраля 2027, 15:00 МСК
const CONTEST_END = new Date("2027-02-13T15:00:00+03:00").getTime();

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

  if (tab === "contest") {
    startContestTimer();
    loadContest();
  }
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    switchTab(button.dataset.tab);
  });
});

// Профиль
function setupProfile() {
  const firstName = user.first_name || "";
  const lastName = user.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim() || "Пользователь";
  const username = user.username ? `@${user.username}` : "Не указан";

  if ($("username")) $("username").textContent = fullName;
  if ($("profile-username")) $("profile-username").textContent = username;
  if ($("telegram-id")) $("telegram-id").textContent = user.id || "—";
}

// Форматирование даты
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

// Подписка
async function loadAccount() {
  if (!user.id) {
    if ($("connection-status")) {
      $("connection-status").textContent = "Открой через Telegram";
    }
    if ($("key-status")) $("key-status").textContent = "Недоступно";
    return;
  }

  if ($("connection-status")) {
    $("connection-status").textContent = "Загрузка...";
  }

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

    if ($("connection-status")) {
      $("connection-status").textContent = "Ошибка загрузки";
    }
    if ($("key-status")) $("key-status").textContent = "Попробуй позже";

    showToast("Не удалось загрузить данные");
  }
}

// Копирование ключа
if ($("copy-key")) {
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
}

// Создание платежа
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

// Обратный отсчёт конкурса
function startContestTimer() {
  const timer = $("contest-timer");
  const label = document.querySelector(".contest-timer-label");

  if (!timer) return;

  if (contestTimerInterval) {
    clearInterval(contestTimerInterval);
  }

  function updateTimer() {
    const difference = CONTEST_END - Date.now();

    if (difference <= 0) {
      timer.textContent = "КОНКУРС ЗАВЕРШЁН";
      if (label) label.textContent = "СПАСИБО ЗА УЧАСТИЕ";
      clearInterval(contestTimerInterval);
      return;
    }

    const days = Math.floor(difference / 86400000);
    const hours = Math.floor((difference % 86400000) / 3600000);
    const minutes = Math.floor((difference % 3600000) / 60000);
    const seconds = Math.floor((difference % 60000) / 1000);

    timer.textContent =
      `${days}д ${String(hours).padStart(2, "0")}:` +
      `${String(minutes).padStart(2, "0")}:` +
      `${String(seconds).padStart(2, "0")}`;

    if (label) label.textContent = "ДНИ · ЧАСЫ · МИНУТЫ · СЕКУНДЫ";
  }

  updateTimer();
  contestTimerInterval = setInterval(updateTimer, 1000);
}

// Загрузка конкурсных билетов
async function loadContest(force = false) {
  if (contestLoading || (contestLoaded && !force)) return;

  const numberElement = $("contest-number");
  const ticketsElement = $("contest-tickets");
  const listElement = $("contest-ticket-list");

  if (!numberElement || !ticketsElement || !listElement) return;

  if (!tg?.initData) {
    numberElement.textContent = "—";
    ticketsElement.textContent = "—";
    listElement.textContent =
      "Открой приложение через Telegram, чтобы увидеть свои билеты.";
    return;
  }

  contestLoading = true;

  numberElement.textContent = "…";
  ticketsElement.textContent = "…";
  listElement.textContent = "Загружаем твои билеты...";

  try {
    const response = await fetch("/api/contest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        initData: tg.initData
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        `${data.error || "Ошибка"} | Этап: ${data.stage || "неизвестен"} | Код: ${data.status || response.status} | ${data.details || ""}`
      );
    }

    if (!data.participant) {
      numberElement.textContent = "—";
      ticketsElement.textContent = "0";
      listElement.textContent =
        "Ты пока не участвуешь в конкурсе. Билеты появятся после подтверждения новой покупки.";
      contestLoaded = true;
      return;
    }

    const participantNumber = String(data.participant_number)
      .padStart(6, "0");

    numberElement.textContent = participantNumber;
    ticketsElement.textContent = data.ticket_count ?? 0;

    if (Array.isArray(data.tickets) && data.tickets.length > 0) {
      listElement.replaceChildren();

      data.tickets.forEach(ticket => {
        const item = document.createElement("div");
        item.textContent = ticket.ticket_code;
        listElement.appendChild(item);
      });
    } else {
      listElement.textContent = "Пока билетов нет.";
    }

    contestLoaded = true;

  } catch (error) {
    console.error("Contest error:", error);

    numberElement.textContent = "—";
    ticketsElement.textContent = "—";
    listElement.textContent =
      error.message || "Не удалось загрузить билеты.";

    showToast("Ошибка загрузки конкурса");

  } finally {
    contestLoading = false;
  }
}

// Запуск
setupProfile();
loadAccount();
