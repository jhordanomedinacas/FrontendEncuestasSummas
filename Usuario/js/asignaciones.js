/* ============================================================
   asignaciones.js — "Mis encuestas" del Encuestador
============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  cargarMisEncuestas();
  cargarEstadisticas();

  document.querySelectorAll(".asesor-tab").forEach((tab) => {
    tab.addEventListener("click", () => cambiarTab(tab.dataset.tab));
  });
});

function cambiarTab(tab) {
  document.querySelectorAll(".asesor-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab));
  document.getElementById("panelAsignadas").hidden = tab !== "asignadas";
  document.getElementById("panelTrabajadas").hidden = tab !== "trabajadas";
}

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
        ${a.RequiereAudio ? `<span class="req-chip"><img src="assets/requiere-audio.png" alt="Audio"> Requiere audio</span>` : ""}
        ${a.RequiereGeolocacion ? `<span class="req-chip"><img src="assets/requiere-ubicacion.png" alt="Ubicación"> Requiere ubicación</span>` : ""}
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

/* ---------------------------------------------------------------
   Estadísticas: tarjetas resumen + "Encuestas trabajadas"
--------------------------------------------------------------- */
const NOMBRES_MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

async function cargarEstadisticas() {
  try {
    const stats = await AsignacionesAPI.misEstadisticas();

    document.getElementById("statMesActual").textContent = stats.totalMesActual;
    document.getElementById("statAvance").textContent = `${stats.porcentajeAvance}%`;
    document.getElementById("statAsignadas").textContent = stats.totalAsignadas;

    renderMesesTrabajados(stats.ultimosTresMeses);
  } catch (err) {
    showToast(err.message);
  }
}

function renderMesesTrabajados(meses) {
  const wrap = document.getElementById("listaMeses");
  document.getElementById("sinTrabajadas").hidden = meses.length !== 0;

  const max = Math.max(...meses.map((m) => m.Total), 1);

  wrap.innerHTML = meses
    .map((m) => {
      const [anio, mesNum] = m.Mes.split("-");
      const nombreMes = NOMBRES_MESES[Number(mesNum) - 1];
      const porcentaje = Math.round((m.Total / max) * 100);
      return `
      <div class="mes-trabajado-row">
        <div class="mes-trabajado-label">
          <strong>${nombreMes} ${anio}</strong>
          <span>${m.Total} entrevista(s)</span>
        </div>
        <div class="mes-trabajado-bar"><div class="mes-trabajado-fill" style="width:${porcentaje}%"></div></div>
      </div>
    `;
    })
    .join("");
}
