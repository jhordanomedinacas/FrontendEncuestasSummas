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

document.addEventListener("DOMContentLoaded", () => {
  const usuario = obtenerUsuarioActual();
  if (!usuario) return; // ya se está redirigiendo a login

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
