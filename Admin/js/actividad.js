/* ============================================================
   actividad.js — bitácora de acciones de Admin/Supervisor
============================================================ */

let actividadCache = [];

document.addEventListener("DOMContentLoaded", async () => {
  await cargarActividad();
  document.getElementById("actividadSearch").addEventListener("input", renderActividad);
});

async function cargarActividad() {
  try {
    actividadCache = await ActividadAPI.listar();
    renderActividad();
  } catch (err) {
    showToast(err.message);
  }
}

function renderActividad() {
  const q = (document.getElementById("actividadSearch").value || "").toLowerCase();
  const body = document.getElementById("actividadTableBody");

  const filtered = actividadCache.filter((a) => {
    const texto = `${a.NombreCompleto || ""} ${a.Correo || ""} ${a.Accion || ""} ${a.Detalle || ""}`.toLowerCase();
    return texto.includes(q);
  });

  document.getElementById("actividadEmpty").hidden = filtered.length !== 0;

  body.innerHTML = filtered
    .map((a) => {
      const geo = a.Distrito
        ? [a.Departamento, a.Distrito].filter(Boolean).join(" - ")
        : a.Latitud != null && a.Longitud != null
        ? `${a.Latitud}, ${a.Longitud}`
        : "No disponible";
      return `
    <tr>
      <td>
        <div class="cell-user">
          <div class="avatar-sm">${initials(a.NombreCompleto || "??")}</div>
          <div><strong>${a.NombreCompleto || "Usuario eliminado"}</strong><span>${a.Correo || ""}</span></div>
        </div>
      </td>
      <td><span class="badge ${a.Rol === "Administrador" ? "info" : "pending"}">${a.Rol || "—"}</span></td>
      <td>${a.Entidad || "—"}</td>
      <td>${a.Detalle || a.Accion}</td>
      <td>${geo}</td>
      <td>${new Date(a.FechaHora).toLocaleString("es-PE")}</td>
    </tr>
  `;
    })
    .join("");
}
