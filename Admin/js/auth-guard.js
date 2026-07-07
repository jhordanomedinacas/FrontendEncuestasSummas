/* ============================================================
   auth-guard.js — protege las páginas del panel admin
   Debe cargarse DESPUÉS de api.js
============================================================ */

// Chequeo inmediato (no espera a DOMContentLoaded) para minimizar el
// parpadeo de contenido antes de redirigir si no hay sesión.
(function verificarSesion() {
  if (!obtenerToken()) {
    window.location.href = "../index.html";
  }
})();

const VISTA_A_ARCHIVO = {
  dashboard: "index.html",
  encuestas: "encuestas.html",
  encuestados: "encuestados.html",
  actividad: "actividad.html",
};

function paginaActual() {
  const path = window.location.pathname;
  if (path.endsWith("usuarios.html")) return "usuarios";
  if (path.endsWith("encuestas.html")) return "encuestas";
  if (path.endsWith("encuestados.html")) return "encuestados";
  if (path.endsWith("actividad.html")) return "actividad";
  return "dashboard";
}

function filtrarMenuSegunVistas(vistas) {
  // "Usuarios" nunca es visible para Supervisor, sin importar sus vistas
  document.querySelectorAll('.nav-item[href="usuarios.html"]').forEach((el) => el.remove());

  Object.entries(VISTA_A_ARCHIVO).forEach(([vista, archivo]) => {
    if (!vistas.includes(vista)) {
      document.querySelectorAll(`.nav-item[href="${archivo}"]`).forEach((el) => el.remove());
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const usuario = obtenerUsuarioActual();
  if (!usuario) return; // ya se está redirigiendo a login

  // Este panel es solo para Administrador/Supervisor — un Encuestador no
  // tiene permisos aquí (el backend igual lo rechazaría en cada request).
  if (usuario.rol !== "Administrador" && usuario.rol !== "Supervisor") {
    window.location.href = "../Usuario/index.html";
    return;
  }

  if (usuario.rol === "Supervisor") {
    const vistas = usuario.vistasPermitidas || [];
    const pagina = paginaActual();

    // Usuarios nunca es accesible para Supervisor, y ninguna página fuera
    // de sus vistas asignadas — lo mandamos a la primera que sí tenga.
    if (pagina === "usuarios" || !vistas.includes(pagina)) {
      const primeraPermitida = Object.keys(VISTA_A_ARCHIVO).find((v) => vistas.includes(v));
      if (primeraPermitida) {
        window.location.href = VISTA_A_ARCHIVO[primeraPermitida];
      } else {
        // no tiene ninguna vista asignada todavía: no hay a dónde mandarlo
        document.body.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;text-align:center;padding:20px;">Tu cuenta de Supervisor todavía no tiene vistas asignadas. Pídele al Administrador que te habilite acceso.</div>';
      }
      return;
    }

    filtrarMenuSegunVistas(vistas);
  }

  const avatarEl = document.getElementById("sidebarAvatar");
  const nombreEl = document.getElementById("sidebarNombre");
  const rolEl = document.getElementById("sidebarRol");

  if (avatarEl) avatarEl.textContent = initials(usuario.nombreCompleto || usuario.correo);
  if (nombreEl) nombreEl.textContent = usuario.nombreCompleto || usuario.correo;
  if (rolEl) rolEl.textContent = usuario.rol || "";

  const btnLogout = document.getElementById("btnLogout");
  if (btnLogout) {
    btnLogout.addEventListener("click", () => {
      cerrarSesion();
    });
  }
});
