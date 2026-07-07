/* ============================================================
   recuperar.js — recuperación de contraseña, 2 pasos (igual que 2FA)
============================================================ */

let correoParaRecuperar = null;

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("solicitarForm").addEventListener("submit", manejarSolicitar);
  document.getElementById("restablecerForm").addEventListener("submit", manejarRestablecer);
  document.getElementById("btnReenviarCodigo").addEventListener("click", (e) => {
    e.preventDefault();
    reenviarCodigo();
  });
  document.getElementById("btnVolverPaso1").addEventListener("click", (e) => {
    e.preventDefault();
    volverAPaso1();
  });
});

function mostrarVista(idVista) {
  ["vistaSolicitar", "vistaCodigo", "vistaExito"].forEach((id) => {
    document.getElementById(id).style.display = id === idVista ? "block" : "none";
  });
}

function mostrarError(idContenedor, mensaje) {
  const el = document.getElementById(idContenedor);
  el.textContent = mensaje;
  el.style.display = "block";
}
function ocultarError(idContenedor) {
  document.getElementById(idContenedor).style.display = "none";
}

async function manejarSolicitar(e) {
  e.preventDefault();
  ocultarError("solicitarError");

  const correo = document.getElementById("inputCorreoRecuperar").value.trim();
  if (!correo) {
    mostrarError("solicitarError", "Ingresa tu correo.");
    return;
  }

  const btn = document.getElementById("btnSolicitar");
  btn.disabled = true;
  const textoOriginal = btn.innerHTML;
  btn.innerHTML = "Enviando...";

  try {
    await AuthAPI.solicitarRecuperacion(correo);
    correoParaRecuperar = correo;
    document.getElementById("subtitleCorreoRecuperar").textContent =
      `Si "${correo}" está registrado, te enviamos un código de 6 dígitos.`;
    mostrarVista("vistaCodigo");
  } catch (err) {
    // el backend siempre responde genérico — esto solo cubre errores de red/servidor
    mostrarError("solicitarError", err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = textoOriginal;
  }
}

async function manejarRestablecer(e) {
  e.preventDefault();
  ocultarError("restablecerError");

  const codigo = document.getElementById("inputCodigoRecuperar").value.trim();
  const nuevaContrasena = document.getElementById("inputNuevaContrasena").value;
  const confirmarContrasena = document.getElementById("inputConfirmarContrasena").value;

  if (!codigo || codigo.length !== 6) {
    mostrarError("restablecerError", "Ingresa el código de 6 dígitos.");
    return;
  }
  if (nuevaContrasena.length < 8) {
    mostrarError("restablecerError", "La contraseña debe tener al menos 8 caracteres.");
    return;
  }
  if (nuevaContrasena !== confirmarContrasena) {
    mostrarError("restablecerError", "Las contraseñas no coinciden.");
    return;
  }

  const btn = document.getElementById("btnRestablecer");
  btn.disabled = true;
  const textoOriginal = btn.innerHTML;
  btn.innerHTML = "Cambiando...";

  try {
    const data = await AuthAPI.restablecerPassword(correoParaRecuperar, codigo, nuevaContrasena);
    if (!data.ok) {
      mostrarError("restablecerError", data.mensaje || "El código no es válido o ya expiró.");
      return;
    }
    mostrarVista("vistaExito");
  } catch (err) {
    mostrarError("restablecerError", err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = textoOriginal;
  }
}

async function reenviarCodigo() {
  if (!correoParaRecuperar) {
    volverAPaso1();
    return;
  }
  try {
    await AuthAPI.solicitarRecuperacion(correoParaRecuperar);
    const subtitulo = document.getElementById("subtitleCorreoRecuperar");
    const original = subtitulo.textContent;
    subtitulo.textContent = "Te enviamos un nuevo código.";
    setTimeout(() => {
      subtitulo.textContent = original;
    }, 4000);
  } catch (err) {
    mostrarError("restablecerError", err.message);
  }
}

function volverAPaso1() {
  ocultarError("restablecerError");
  document.getElementById("inputCodigoRecuperar").value = "";
  document.getElementById("inputNuevaContrasena").value = "";
  document.getElementById("inputConfirmarContrasena").value = "";
  mostrarVista("vistaSolicitar");
}
