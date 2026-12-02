import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth } from "../firebase/config.js";
import { obtenerPerfilUsuario } from "../services/authService.js";

const form = document.getElementById("login-form");
const msg = document.getElementById("mensaje");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

document.querySelectorAll(".toggle-password").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute("aria-label", visible ? "Ocultar contraseña" : "Mostrar contraseña");
    button.querySelector("i").className = visible ? "bi bi-eye-slash" : "bi bi-eye";
  });
});

function mensajeErrorLogin(error) {
  const mensajes = {
    "auth/invalid-email": "El correo electrónico no tiene un formato válido.",
    "auth/user-not-found": "No existe una cuenta con ese correo.",
    "auth/wrong-password": "La contraseña es incorrecta.",
    "auth/invalid-credential": "El correo o la contraseña son incorrectos.",
    "auth/user-disabled": "Esta cuenta está deshabilitada.",
    "auth/too-many-requests": "Hubo demasiados intentos. Inténtalo más tarde.",
    "auth/network-request-failed": "No se pudo conectar. Comprueba tu conexión."
  };

  return mensajes[error.code] || "No se pudo iniciar sesión. Inténtalo nuevamente.";
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
    const perfil = await obtenerPerfilUsuario(auth.currentUser.uid);
    msg.innerHTML = '<div class="alert alert-success">Inicio de sesión correcto.</div>';
    setTimeout(() => {
      location.href = perfil?.rol === "admin" ? "../pages/admin/index.html" : "../../index.html";
    }, 700);
  } catch (err) {
    console.error(err);
    msg.replaceChildren();
    const alert = document.createElement("div");
    alert.className = "alert alert-danger";
    alert.textContent = mensajeErrorLogin(err);
    msg.append(alert);
  }
});