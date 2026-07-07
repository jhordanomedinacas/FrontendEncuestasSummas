/* ============================================================
   session.js — si ya hay una sesión activa (token guardado),
   no tiene sentido mostrar el login de nuevo: manda directo
   al panel que corresponda según el rol.
============================================================ */
(function verificarSesionExistente() {
  if (typeof obtenerToken !== "function" || !obtenerToken()) return;

  const usuario = typeof obtenerUsuarioActual === "function" ? obtenerUsuarioActual() : null;
  const rol = usuario ? usuario.rol : null;
  const destino = rol === "Administrador" || rol === "Supervisor" ? "Admin/index.html" : "Usuario/index.html";
  window.location.href = destino;
})();
