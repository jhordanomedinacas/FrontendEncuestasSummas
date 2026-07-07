/* ============================================================
   asignaciones.js — "Mis encuestas" del Asesor
============================================================ */

document.addEventListener("DOMContentLoaded", cargarMisEncuestas);

async function cargarMisEncuestas() {
  try {
    const asignaciones = await AsignacionesAPI.misEncuestas();
    renderAsignaciones(asignaciones);
  } catch (err) {
    showToast(err.message);
  }
}

function renderAsignaciones(asignaciones) {
  const wrap = document.getElementById("listaAsignaciones");
  document.getElementById("sinAsignaciones").hidden = asignaciones.length !== 0;

  wrap.innerHTML = asignaciones
    .map(
      (a) => `
    <div class="encuesta-card">
      <div class="encuesta-card-top">
        <span class="survey-card-id">${a.EncuestaId}</span>
        <span class="badge ${a.EstadoAsignacion === "EnCurso" ? "pending" : "info"}">${a.EstadoAsignacion}</span>
      </div>
      <h3>${a.Titulo}</h3>
      <p>${a.Descripcion || "Sin descripción"}</p>
      <div class="encuesta-card-requisitos">
        ${a.RequiereAudio ? `<span class="req-chip">🎙️ Requiere audio</span>` : ""}
        ${a.RequiereGeolocacion ? `<span class="req-chip">📍 Requiere ubicación</span>` : ""}
      </div>
      <button class="btn-primary full" data-abrir="${a.AsignacionId}" data-encuesta="${a.EncuestaId}">
        ${a.EstadoAsignacion === "EnCurso" ? "Continuar" : "Comenzar"}
      </button>
    </div>
  `
    )
    .join("");

  wrap.querySelectorAll("[data-abrir]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const asignacionId = btn.dataset.abrir;
      const encuestaId = btn.dataset.encuesta;
      window.location.href = `responder.html?asignacionId=${asignacionId}&encuestaId=${encuestaId}`;
    });
  });
}
