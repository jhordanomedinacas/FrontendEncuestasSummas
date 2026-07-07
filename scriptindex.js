/* ============================================================
   scriptindex.js — lógica real del login (Summas / PAS)
   Reemplaza cualquier lógica anterior de otro proyecto.
   Depende de api.js (cargado antes que este archivo).
============================================================ */

let usuarioIdPendiente = null;
let ultimoCorreo = null;
let ultimaPassword = null; // solo en memoria, nunca se persiste — se usa para "Reenviar código"
let timerInterval = null;

/** A dónde mandar a cada usuario según su rol, tras loguearse. */
function destinoSegunRol(rol) {
  if (rol === "Administrador" || rol === "Supervisor") return "Admin/index.html";
  return "Usuario/index.html"; // Asesor y cualquier otro rol de campo
}

document.addEventListener("DOMContentLoaded", () => {
  // ---- animación de entrada de los inputs (se mantiene igual que antes) ----
  document.querySelectorAll(".input-group").forEach((el, index) => {
    el.style.opacity = "0";
    el.style.transform = "translateY(10px)";
    setTimeout(() => {
      el.style.transition = "all 0.6s ease";
      el.style.opacity = "1";
      el.style.transform = "translateY(0)";
    }, 400 + index * 150);
  });

  inicializarTogglePassword();
  inicializarLoginForm();
  inicializarOtp();

  document.getElementById("btnReenviar").addEventListener("click", (e) => {
    e.preventDefault();
    reenviarCodigo();
  });
  document.getElementById("btnVolver").addEventListener("click", (e) => {
    e.preventDefault();
    volverALogin();
  });
});

/* ---------------------------------------------------------------
   Mostrar/ocultar contraseña
--------------------------------------------------------------- */
function inicializarTogglePassword() {
  const toggle = document.getElementById("togglePassword");
  const input = document.getElementById("inputContrasena");
  const lineaOjo = document.querySelector("#iconoOjo line");

  toggle.addEventListener("click", () => {
    const mostrando = input.type === "text";
    input.type = mostrando ? "password" : "text";
    if (lineaOjo) lineaOjo.style.display = mostrando ? "" : "none";
    toggle.setAttribute("aria-label", mostrando ? "Mostrar contraseña" : "Ocultar contraseña");
  });
}

/* ---------------------------------------------------------------
   PASO 1: correo + contraseña
--------------------------------------------------------------- */
function inicializarLoginForm() {
  const form = document.getElementById("loginForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    ocultarErrorLogin();

    const correo = document.getElementById("inputCorreo").value.trim();
    const password = document.getElementById("inputContrasena").value;

    const btn = document.getElementById("btnLogin");
    btn.disabled = true;
    const textoOriginal = btn.innerHTML;
    btn.innerHTML = "Verificando...";

    try {
      const data = await AuthAPI.login(correo, password);

      if (data.requiere2FA === false) {
        guardarSesion(data.token, data.usuario);
        window.location.href = destinoSegunRol(data.usuario.rol);
        return;
      }

      usuarioIdPendiente = data.usuarioId;
      ultimoCorreo = correo;
      ultimaPassword = password;

      mostrarVista("vista2FA");
      limpiarOtp();
      iniciarTemporizador();
      document.querySelector(".otp-box").focus();
    } catch (err) {
      mostrarErrorLogin(err.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = textoOriginal;
    }
  });
}

function mostrarErrorLogin(mensaje) {
  const el = document.getElementById("loginError");
  el.textContent = mensaje;
  el.style.display = "block";
}
function ocultarErrorLogin() {
  document.getElementById("loginError").style.display = "none";
}

/* ---------------------------------------------------------------
   PASO 2: casillas OTP
--------------------------------------------------------------- */
function inicializarOtp() {
  const boxes = Array.from(document.querySelectorAll(".otp-box"));

  boxes.forEach((box, i) => {
    box.addEventListener("input", () => {
      box.value = box.value.replace(/[^0-9]/g, "").slice(0, 1);
      if (box.value && i < boxes.length - 1) boxes[i + 1].focus();
      actualizarEstadoBotonVerificar();
    });

    box.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !box.value && i > 0) {
        boxes[i - 1].focus();
      }
    });

    box.addEventListener("paste", (e) => {
      e.preventDefault();
      const pegado = (e.clipboardData.getData("text") || "").replace(/[^0-9]/g, "").slice(0, boxes.length);
      pegado.split("").forEach((char, idx) => {
        if (boxes[idx]) boxes[idx].value = char;
      });
      const siguiente = boxes[Math.min(pegado.length, boxes.length - 1)];
      if (siguiente) siguiente.focus();
      actualizarEstadoBotonVerificar();
    });
  });

  document.getElementById("btnVerificar").addEventListener("click", verificarCodigo);
}

function obtenerCodigoOtp() {
  return Array.from(document.querySelectorAll(".otp-box"))
    .map((b) => b.value)
    .join("");
}

function limpiarOtp() {
  document.querySelectorAll(".otp-box").forEach((b) => (b.value = ""));
  actualizarEstadoBotonVerificar();
}

function actualizarEstadoBotonVerificar() {
  const codigo = obtenerCodigoOtp();
  document.getElementById("btnVerificar").disabled = codigo.length !== 6;
}

async function verificarCodigo() {
  const codigo = obtenerCodigoOtp();
  if (codigo.length !== 6) return;

  const btn = document.getElementById("btnVerificar");
  btn.disabled = true;
  const textoOriginal = btn.innerHTML;
  btn.innerHTML = "Verificando...";

  try {
    const data = await AuthAPI.verify2FA(usuarioIdPendiente, codigo);
    guardarSesion(data.token, data.usuario);
    detenerTemporizador();
    window.location.href = destinoSegunRol(data.usuario.rol);
  } catch (err) {
    mostrarAlerta2FA(err.message);
    limpiarOtp();
    document.querySelector(".otp-box").focus();
  } finally {
    btn.innerHTML = textoOriginal;
    actualizarEstadoBotonVerificar();
  }
}

function mostrarAlerta2FA(mensaje) {
  const el = document.getElementById("alertaContrasena");
  el.textContent = mensaje;
  el.style.display = "block";
}
function ocultarAlerta2FA() {
  document.getElementById("alertaContrasena").style.display = "none";
}

/* ---------------------------------------------------------------
   Temporizador (5 minutos, igual al vencimiento del código en el backend)
--------------------------------------------------------------- */
function iniciarTemporizador(segundosIniciales = 300) {
  detenerTemporizador();
  let restante = segundosIniciales;
  actualizarDisplayTemporizador(restante);

  timerInterval = setInterval(() => {
    restante--;
    actualizarDisplayTemporizador(restante);
    if (restante <= 0) {
      detenerTemporizador();
      mostrarAlerta2FA("El código expiró. Solicita uno nuevo con 'Reenviar'.");
      document.getElementById("btnVerificar").disabled = true;
    }
  }, 1000);
}

function detenerTemporizador() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
}

function actualizarDisplayTemporizador(segundos) {
  const min = Math.floor(segundos / 60);
  const seg = segundos % 60;
  document.getElementById("timerDisplay").textContent = `${min}:${String(seg).padStart(2, "0")}`;
}

/* ---------------------------------------------------------------
   Reenviar código / volver al login
--------------------------------------------------------------- */
async function reenviarCodigo() {
  if (!ultimoCorreo || !ultimaPassword) {
    volverALogin();
    return;
  }
  try {
    ocultarAlerta2FA();
    const data = await AuthAPI.login(ultimoCorreo, ultimaPassword);
    usuarioIdPendiente = data.usuarioId;
    limpiarOtp();
    iniciarTemporizador();
    document.getElementById("btnVerificar").disabled = true;

    const subtitulo = document.getElementById("subtitleCorreo");
    const textoOriginal = subtitulo.textContent;
    subtitulo.textContent = "Te enviamos un nuevo código a tu correo.";
    setTimeout(() => {
      subtitulo.textContent = textoOriginal;
    }, 4000);
  } catch (err) {
    mostrarAlerta2FA(err.message);
  }
}

function volverALogin() {
  detenerTemporizador();
  ocultarAlerta2FA();
  limpiarOtp();
  usuarioIdPendiente = null;
  ultimaPassword = null;
  mostrarVista("vistaLogin");
}

/* ---------------------------------------------------------------
   Utilidad: alterna entre las 3 vistas del contenedor
--------------------------------------------------------------- */
function mostrarVista(idVista) {
  ["vistaLogin", "vista2FA", "vistaAlertaContrasena"].forEach((id) => {
    document.getElementById(id).style.display = id === idVista ? "block" : "none";
  });
}
