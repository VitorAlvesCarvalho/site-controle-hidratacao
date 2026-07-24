import { logout, watchAuth } from "./auth.js";
import {
  formatDateTitle,
  formatMonthTitle,
  formatShortDate,
  getLocalDateId,
  getLocalMonthId,
} from "./dateUtils.js";
import { getCoupleUsers, getUserProfile } from "./users.js";
import {
  changeBottleCount,
  getDayForUsers,
  getMonthForUsers,
  getTotalForUsers,
  watchDailyIntake,
} from "./waterIntake.js";

const currentUserName = document.querySelector("#current-user-name");
const logoutButton = document.querySelector("#logout-button");
const statusBanner = document.querySelector("#status-banner");
const periodLabel = document.querySelector("#period-label");
const periodTitle = document.querySelector("#period-title");
const periodDescription = document.querySelector("#period-description");
const summaryStats = document.querySelector("#summary-stats");
const peopleGrid = document.querySelector("#people-grid");
const tabs = document.querySelectorAll("[data-view]");
const dayForm = document.querySelector("#day-form");
const monthForm = document.querySelector("#month-form");
const dayInput = document.querySelector("#day-input");
const monthInput = document.querySelector("#month-input");
const dailyBreakdown = document.querySelector("#daily-breakdown");
const breakdownList = document.querySelector("#breakdown-list");

let state = {
  currentUser: null,
  currentProfile: null,
  coupleUsers: [],
  selectedView: "today",
  selectedDate: getLocalDateId(),
  selectedMonth: getLocalMonthId(),
  intakes: {},
  currentBreakdown: [],
  unsubscribeDaily: [],
  isLoading: true,
  lastFeedback: null,
};

let feedbackTimer = null;

function showStatus(message, type = "error") {
  statusBanner.textContent = message;
  statusBanner.dataset.type = type;
  statusBanner.classList.remove("hidden");

  if (type === "success") {
    window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(clearStatus, 2400);
  }
}

function clearStatus() {
  statusBanner.textContent = "";
  statusBanner.classList.add("hidden");
}

function setLoading(isLoading, message = "Carregando seus dados...") {
  state.isLoading = isLoading;

  if (isLoading) {
    periodTitle.textContent = message;
    periodDescription.textContent = "Preparando a visão do período e sincronizando os registros.";
    peopleGrid.innerHTML = "";
    peopleGrid.append(createSkeletonCard(), createSkeletonCard());
    summaryStats.innerHTML = `
      <article class="metric-card skeleton-metric total-duo-card"></article>
    `;
  }
}

function createSkeletonCard() {
  const card = document.createElement("article");
  card.className = "person-card skeleton";
  card.innerHTML = `
    <div class="skeleton-row">
      <div class="skeleton-avatar"></div>
      <div class="skeleton-line short"></div>
    </div>
    <div class="skeleton-number"></div>
    <div class="skeleton-line"></div>
    <div class="skeleton-actions"></div>
  `;
  return card;
}

function pluralizeBottles(value) {
  return value === 1 ? "garrafa" : "garrafas";
}

function pickFirstTextValue(user, fieldNames) {
  if (!user) {
    return "";
  }

  for (const fieldName of fieldNames) {
    const exactValue = user[fieldName];

    if (typeof exactValue === "string" && exactValue.trim()) {
      return exactValue.trim();
    }
  }

  const normalizedTargets = fieldNames.map((fieldName) => fieldName.toLowerCase());
  const matchingEntry = Object.entries(user).find(([key, value]) => {
    return typeof value === "string" && value.trim() && normalizedTargets.includes(key.toLowerCase());
  });

  if (matchingEntry) {
    return matchingEntry[1].trim();
  }

  const looseEntry = Object.entries(user).find(([key, value]) => {
    const normalizedKey = key.toLowerCase();
    return (
      typeof value === "string" &&
      value.trim() &&
      (normalizedKey.includes("nome") ||
        normalizedKey.includes("name") ||
        normalizedKey.includes("apelido") ||
        normalizedKey.includes("usuario") ||
        normalizedKey.includes("user"))
    );
  });

  return looseEntry ? looseEntry[1].trim() : "";
}

function getUserDisplayName(user, isCurrentUser = false) {
  const fallbackFromEmail = state.currentUser?.email?.split("@")[0];
  const name = pickFirstTextValue(user, [
    "name",
    "nome",
    "fullName",
    "nomeCompleto",
    "displayName",
    "display_name",
    "firstName",
    "first_name",
    "username",
    "userName",
    "nomeUsuario",
    "apelido",
    "email",
  ]);

  if (name.includes("@")) {
    return name.split("@")[0];
  }

  return name || (isCurrentUser ? state.currentUser?.displayName || fallbackFromEmail : "Perfil");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getTotal() {
  return state.coupleUsers.reduce((total, user) => {
    return total + Number(state.intakes[user.uid]?.bottles || 0);
  }, 0);
}

function waterIcon() {
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.75C9.02 6.4 5.5 10.58 5.5 14.12a6.5 6.5 0 0 0 13 0C18.5 10.58 14.98 6.4 12 2.75Z" />
      <path d="M9.3 14.45c0 1.5 1.18 2.72 2.7 2.72" />
    </svg>
  `;
}

function getInitials(name) {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function getOrderedUsers() {
  return [...state.coupleUsers].sort((userA, userB) => {
    if (userA.uid === state.currentUser?.uid) {
      return -1;
    }

    if (userB.uid === state.currentUser?.uid) {
      return 1;
    }

    return 0;
  });
}

function getIntakeValue(uid) {
  return Number(state.intakes[uid]?.bottles || 0);
}

function renderHeader() {
  currentUserName.textContent = getUserDisplayName(state.currentProfile, true) || "usuário";
}

function renderTabs() {
  tabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === state.selectedView);
  });

  dayForm.classList.toggle("hidden", state.selectedView !== "day");
  monthForm.classList.toggle("hidden", state.selectedView !== "month");
}

function getContextText() {
  if (state.selectedView === "today") {
    return "garrafas hoje";
  }

  if (state.selectedView === "day") {
    return `garrafas em ${formatDateTitle(state.selectedDate)}`;
  }

  if (state.selectedView === "month") {
    return `garrafas em ${formatMonthTitle(state.selectedMonth)}`;
  }

  return "garrafas no total";
}

function renderSummary() {
  const total = getTotal();

  if (state.selectedView === "today") {
    periodLabel.textContent = "Hoje";
    periodTitle.textContent = formatDateTitle(state.selectedDate);
    periodDescription.textContent = "O painel principal mostra o consumo de hoje e deixa o registro do seu card sempre ao alcance.";
  } else if (state.selectedView === "day") {
    periodLabel.textContent = "Dia selecionado";
    periodTitle.textContent = formatDateTitle(state.selectedDate);
    periodDescription.textContent = "Consulte um dia específico sem alterar a rotina atual.";
  } else if (state.selectedView === "month") {
    periodLabel.textContent = "Mês selecionado";
    periodTitle.textContent = formatMonthTitle(state.selectedMonth);
    periodDescription.textContent = "Veja o acumulado mensal e a evolução registrada ao longo dos dias.";
  } else {
    periodLabel.textContent = "Todo o período";
    periodTitle.textContent = "Total geral";
    periodDescription.textContent = "Uma visão consolidada de tudo que já foi registrado.";
  }

  renderSummaryStats();
}

function renderSummaryStats() {
  if (!summaryStats) {
    return;
  }

  const orderedUsers = getOrderedUsers();
  const total = getTotal();

  if (orderedUsers.length === 0) {
    summaryStats.innerHTML = `
      <article class="metric-card empty">
        <span>Carregando</span>
        <strong>...</strong>
        <small>Buscando perfis vinculados</small>
      </article>
    `;
    return;
  }

  const names = orderedUsers
    .map((user) => escapeHtml(getUserDisplayName(user, user.uid === state.currentUser.uid)))
    .join(" + ");
  const periodText =
    state.selectedView === "today"
      ? "hoje"
      : state.selectedView === "day"
        ? "neste dia"
        : state.selectedView === "month"
          ? "neste mês"
          : "em todo o período";

  summaryStats.innerHTML = `
    <article class="metric-card primary-metric total-duo-card">
      <span>Total dos dois</span>
      <strong>${total}</strong>
      <small>${total} ${pluralizeBottles(total)} somadas ${periodText}</small>
      <p>${names}</p>
    </article>
  `;
}

function renderPeopleCards() {
  peopleGrid.innerHTML = "";
  const contextText = getContextText();
  const canEditPeriod = state.selectedView === "today" || state.selectedView === "day";
  const orderedUsers = getOrderedUsers();

  orderedUsers.forEach((user) => {
    const value = getIntakeValue(user.uid);
    const isCurrentUser = user.uid === state.currentUser.uid;
    const rawDisplayName = getUserDisplayName(user, isCurrentUser);
    const displayName = escapeHtml(rawDisplayName);
    const initials = escapeHtml(getInitials(rawDisplayName));
    const canEditThisCard = canEditPeriod && isCurrentUser;
    const card = document.createElement("article");
    card.className = `person-card ${isCurrentUser ? "current" : "read-only"} ${state.lastFeedback?.uid === user.uid ? "just-updated" : ""}`;
    card.dataset.uid = user.uid;

    card.innerHTML = `
      <div class="person-card-header">
        <span class="person-avatar" aria-hidden="true">${initials || waterIcon()}</span>
        <div class="person-title">
          <h3>${displayName}</h3>
          <p>${value === 0 ? "Sem registro neste período" : `${value} ${pluralizeBottles(value)} registradas`}</p>
        </div>
      </div>
      <div class="intake-reading">
        <div>
          <span class="intake-number">${value}</span>
          <p class="intake-label">${contextText}</p>
        </div>
        <span class="reading-icon">${waterIcon()}</span>
      </div>
      <div class="stepper ${canEditThisCard ? "" : "hidden"}">
        <button class="step-button" type="button" data-action="decrement" data-uid="${user.uid}" ${value <= 0 ? "disabled" : ""} aria-label="Remover uma garrafa de ${displayName}">−</button>
        <span>${value}</span>
        <button class="step-button add" type="button" data-action="increment" data-uid="${user.uid}" aria-label="Adicionar uma garrafa para ${displayName}">+</button>
      </div>
    `;

    peopleGrid.appendChild(card);
  });
}

function renderBreakdown(breakdown = []) {
  dailyBreakdown.classList.toggle("hidden", state.selectedView !== "month" || breakdown.length === 0);
  breakdownList.innerHTML = "";

  if (state.selectedView !== "month" || breakdown.length === 0) {
    return;
  }

  breakdown.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "breakdown-row";

    const values = state.coupleUsers
      .map((user) => `${escapeHtml(getUserDisplayName(user, user.uid === state.currentUser.uid))}: ${entry.values[user.uid] || 0}`)
      .join("<em></em>");

    row.innerHTML = `<strong>${formatShortDate(entry.date)}</strong><span>${values}</span>`;
    breakdownList.appendChild(row);
  });
}

function render(breakdown = []) {
  state.currentBreakdown = breakdown;
  renderHeader();
  renderTabs();
  renderSummary();
  renderPeopleCards();
  renderBreakdown(breakdown);
}

function stopDailyListeners() {
  state.unsubscribeDaily.forEach((unsubscribe) => unsubscribe());
  state.unsubscribeDaily = [];
}

function setActiveView(view) {
  state.selectedView = view;
  state.currentBreakdown = [];
  clearStatus();
  stopDailyListeners();
}

function handleRealtimeError(error) {
  console.error("Erro ao escutar consumo diário:", error);
  showStatus("Não foi possível carregar os dados. Tente novamente.");
}

function watchSelectedDay(dateId) {
  stopDailyListeners();
  state.intakes = Object.fromEntries(state.coupleUsers.map((user) => [user.uid, { date: dateId, bottles: 0 }]));
  render();

  state.unsubscribeDaily = state.coupleUsers.map((user) =>
    watchDailyIntake(
      user.uid,
      dateId,
      (intake) => {
        state.intakes = {
          ...state.intakes,
          [user.uid]: intake,
        };
        render();
      },
      handleRealtimeError,
    ),
  );
}

async function loadToday() {
  setActiveView("today");
  state.selectedDate = getLocalDateId();
  dayInput.value = state.selectedDate;
  renderTabs();
  watchSelectedDay(state.selectedDate);
}

async function loadDay(dateId) {
  setActiveView("day");
  state.selectedDate = dateId;
  dayInput.value = dateId;
  setLoading(true, "Consultando o dia...");

  try {
    state.intakes = await getDayForUsers(state.coupleUsers, dateId);
    render();
    watchSelectedDay(dateId);
  } catch (error) {
    console.error("Erro ao consultar dia:", error);
    showStatus("Não foi possível carregar os dados. Tente novamente.");
  }
}

async function loadMonth(monthId) {
  setActiveView("month");
  state.selectedMonth = monthId;
  monthInput.value = monthId;
  setLoading(true, "Somando o mês...");

  try {
    const { totals, breakdown } = await getMonthForUsers(state.coupleUsers, monthId);
    state.intakes = totals;
    render(breakdown);
  } catch (error) {
    console.error("Erro ao consultar mês:", error);
    showStatus("Não foi possível carregar os dados. Tente novamente.");
  }
}

async function loadTotal() {
  setActiveView("total");
  setLoading(true, "Somando todo o período...");

  try {
    state.intakes = await getTotalForUsers(state.coupleUsers);
    render();
  } catch (error) {
    console.error("Erro ao consultar total geral:", error);
    showStatus("Não foi possível carregar os dados. Tente novamente.");
  }
}

async function bootstrap(user) {
  setLoading(true);

  try {
    state.currentUser = user;
    state.currentProfile = await getUserProfile(user.uid);
    state.coupleUsers = await getCoupleUsers(state.currentProfile.coupleId);

    if (state.coupleUsers.length === 0) {
      throw new Error("COUPLE_USERS_NOT_FOUND");
    }

    dayInput.value = state.selectedDate;
    monthInput.value = state.selectedMonth;
    await loadToday();
  } catch (error) {
    console.error("Erro ao iniciar dashboard:", error);
    showStatus("Não foi possível carregar os dados. Tente novamente.");
  }
}

watchAuth((user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  bootstrap(user);
});

logoutButton.addEventListener("click", async () => {
  try {
    await logout();
  } catch (error) {
    console.error("Erro ao sair:", error);
    showStatus("Não foi possível sair agora. Tente novamente.");
  }
});

tabs.forEach((tab) => {
  tab.addEventListener("click", async () => {
    const view = tab.dataset.view;

    if (view === "today") {
      await loadToday();
    } else if (view === "day") {
      await loadDay(dayInput.value || getLocalDateId());
    } else if (view === "month") {
      await loadMonth(monthInput.value || getLocalMonthId());
    } else if (view === "total") {
      await loadTotal();
    }
  });
});

dayForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const dateId = dayInput.value;

  if (dateId) {
    await loadDay(dateId);
  }
});

monthForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const monthId = monthInput.value;

  if (monthId) {
    await loadMonth(monthId);
  }
});

peopleGrid.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");

  if (!button) {
    return;
  }

  const uid = button.dataset.uid;

  if (uid !== state.currentUser.uid) {
    showStatus("Você só pode alterar o seu próprio consumo.");
    return;
  }

  const delta = button.dataset.action === "increment" ? 1 : -1;
  const dateId = state.selectedView === "day" ? state.selectedDate : getLocalDateId();

  button.disabled = true;

  try {
    await changeBottleCount(uid, dateId, delta);
    state.lastFeedback = { uid, delta };
    showStatus(delta > 0 ? "Garrafa registrada com sucesso." : "Registro ajustado com sucesso.", "success");
    render();
    window.setTimeout(() => {
      state.lastFeedback = null;
      render();
    }, 520);
  } catch (error) {
    console.error("Erro ao atualizar consumo:", error);
    showStatus("Não foi possível atualizar o consumo. Tente novamente.");
  } finally {
    button.disabled = false;
  }
});
