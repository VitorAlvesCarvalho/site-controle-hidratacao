import { loginWithEmail, watchAuth } from "./auth.js";

const form = document.querySelector("#login-form");
const statusBox = document.querySelector("#login-status");
const loginButton = document.querySelector("#login-button");

function showStatus(message) {
  statusBox.textContent = message;
  statusBox.classList.remove("hidden");
}

function clearStatus() {
  statusBox.textContent = "";
  statusBox.classList.add("hidden");
}

watchAuth((user) => {
  if (user) {
    window.location.href = "index.html";
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearStatus();
  loginButton.disabled = true;
  loginButton.textContent = "Entrando...";

  const formData = new FormData(form);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  try {
    await loginWithEmail(email, password);
  } catch (error) {
    console.error("Erro ao entrar:", error);
    showStatus("Não foi possível entrar. Confira seu e-mail e senha.");
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Entrar";
  }
});
