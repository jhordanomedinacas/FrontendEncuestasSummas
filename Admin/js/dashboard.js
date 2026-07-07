/* ============================================================
   dashboard.js — panel de decisiones: filtros por campaña/rango,
   completado vs pendiente (clickeable), avance por campaña.
============================================================ */

let rangoDiasActual = 7;
let campaniaSeleccionada = "";

document.addEventListener("DOMContentLoaded", async () => {
  await cargarFiltroCampanias();

  document.querySelectorAll(".rango-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".rango-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      rangoDiasActual = Number(btn.dataset.dias);
      document.getElementById("chartRangoTag").textContent = rangoDiasActual === 7 ? "Últimos 7 días" : "Últimos 30 días";
      cargarGrafico();
    });
  });

  document.getElementById("filtroCampania").addEventListener("change", (e) => {
    campaniaSeleccionada = e.target.value;
    cargarGrafico();
  });

  document.getElementById("btnVerPendientes").addEventListener("click", () => {
    window.location.href = "encuestados.html?vista=pendientes";
  });

  initDashboard();
});

async function initDashboard() {
  try {
    const resumen = await DashboardAPI.resumen();
    animarContadores(resumen);
    renderDonut(resumen);
    await cargarGrafico();
    renderTopEncuestas();
    renderCampaniasResumen();
    renderRankingEncuestadores();
  } catch (err) {
    showToast(err.message);
  }
}

async function cargarFiltroCampanias() {
  try {
    const campanias = await CampaniasAPI.listar();
    const sel = document.getElementById("filtroCampania");
    sel.innerHTML =
      `<option value="">Todas las campañas</option>` +
      campanias.map((c) => `<option value="${c.CampaniaId}">${c.Nombre}</option>`).join("");
  } catch (err) {
    showToast(err.message);
  }
}

async function cargarGrafico() {
  try {
    const porDia = await DashboardAPI.respuestasPorDia(rangoDiasActual, campaniaSeleccionada);
    renderBarChart(porDia, rangoDiasActual);
  } catch (err) {
    showToast(err.message);
  }
}

function animarContadores(resumen) {
  const valores = {
    encuestasActivas: resumen.encuestasActivas,
    encuestadosTotales: resumen.encuestadosTotales,
    usuariosActivos: resumen.usuariosActivos,
    audiosRecibidos: resumen.audiosRecibidos,
  };

  document.querySelectorAll(".stat-value").forEach((el) => {
    const key = el.dataset.key;
    const target = valores[key] ?? 0;
    let current = 0;
    const step = Math.max(1, Math.round(target / 40));
    const tick = () => {
      current = Math.min(target, current + step);
      el.textContent = current.toLocaleString("es-PE");
      if (current < target) requestAnimationFrame(tick);
    };
    tick();
  });
}

function renderBarChart(porDia, dias) {
  const barChart = document.getElementById("barChart");

  if (dias === 7) {
    // vista semanal: una barra por día
    const puntos = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const fechaISO = d.toISOString().slice(0, 10);
      const encontrado = (porDia || []).find((p) => p.Fecha.slice(0, 10) === fechaISO);
      puntos.push({
        etiqueta: d.toLocaleDateString("es-PE", { weekday: "short" }),
        titulo: d.toLocaleDateString("es-PE", { day: "2-digit", month: "short" }),
        total: encontrado ? encontrado.Total : 0,
      });
    }
    pintarBarras(barChart, puntos);
    return;
  }

  // vista mensual: agrupado por semana (4-5 barras, más legible que 30 días sueltos)
  const semanas = [];
  const hoy = new Date();
  for (let semana = 4; semana >= 0; semana--) {
    const fin = new Date(hoy);
    fin.setDate(fin.getDate() - semana * 7);
    const inicio = new Date(fin);
    inicio.setDate(inicio.getDate() - 6);

    const total = (porDia || [])
      .filter((p) => {
        const f = new Date(p.Fecha);
        return f >= inicio && f <= fin;
      })
      .reduce((sum, p) => sum + p.Total, 0);

    semanas.push({
      etiqueta: `${inicio.getDate()}/${inicio.getMonth() + 1}`,
      titulo: `Semana del ${inicio.getDate()}/${inicio.getMonth() + 1} al ${fin.getDate()}/${fin.getMonth() + 1}`,
      total,
    });
  }
  pintarBarras(barChart, semanas);
}

function pintarBarras(contenedor, puntos) {
  const max = Math.max(...puntos.map((d) => d.total), 1);
  contenedor.innerHTML = puntos
    .map(
      (d) => `
    <div class="bar-col">
      <div class="bar" style="height:${Math.round((d.total / max) * 100)}%" title="${d.titulo}: ${d.total} respuesta(s)"></div>
      <span class="bar-label">${d.etiqueta}</span>
    </div>
  `
    )
    .join("");
}

function renderDonut(resumen) {
  const completadas = resumen.asignacionesCompletadas || 0;
  const pendientes = resumen.asignacionesPendientes || 0;
  const total = completadas + pendientes;
  const pct = total > 0 ? Math.round((completadas / total) * 100) : 0;

  document.getElementById("donutChart").style.setProperty("--pct", pct);
  document.getElementById("donutPct").textContent = `${pct}%`;
  document.getElementById("donutFinalizadas").textContent = completadas;
  document.getElementById("donutPendientes").textContent = pendientes;
}

async function renderTopEncuestas() {
  try {
    const encuestas = await EncuestasAPI.listar();
    const top = [...encuestas].sort((a, b) => b.TotalRespuestas - a.TotalRespuestas).slice(0, 4);
    document.getElementById("activityList").innerHTML =
      top
        .map(
          (e) => `
      <li><span class="act-dot"></span><div><b>${e.Titulo}</b> tiene ${e.TotalRespuestas} respuesta(s)<span class="act-time">${e.TotalPreguntas} preguntas · ${e.Estado}</span></div></li>
    `
        )
        .join("") || `<p class="muted-text">Aún no hay encuestas.</p>`;

    // Reutilizamos la misma data para "Encuestas con más respuestas"
    document.getElementById("topSurveys").innerHTML =
      top
        .map(
          (e) => `
      <div class="mini-survey-row">
        <span class="msr-name">${e.Titulo}</span>
        <span class="msr-count">${e.TotalRespuestas}</span>
      </div>
    `
        )
        .join("") || `<p class="muted-text">Aún no hay respuestas.</p>`;
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------------------------------------------------------------
   Ranking de encuestadores por % de efectividad
--------------------------------------------------------------- */
async function renderRankingEncuestadores() {
  const body = document.getElementById("rankingTableBody");
  try {
    const ranking = await DashboardAPI.rankingEncuestadores();
    document.getElementById("rankingEmpty").hidden = ranking.length !== 0;

    body.innerHTML = ranking
      .map((r, i) => {
        const pct = r.EfectividadPct;
        const claseBadge = pct == null ? "info" : pct >= 70 ? "ok" : pct >= 40 ? "pending" : "off";
        return `
      <tr>
        <td>${i + 1}</td>
        <td>
          <div class="cell-user">
            <div class="avatar-sm">${initials(r.NombreCompleto)}</div>
            <div><strong>${r.NombreCompleto}</strong><span>${r.Correo}</span></div>
          </div>
        </td>
        <td>${r.TotalAsignadas}</td>
        <td>${r.AsignacionesAtendidas}</td>
        <td>${r.AsignacionesDentroSLA} / ${r.AsignacionesAtendidas}</td>
        <td>${r.TotalRespuestasGeneradas}</td>
        <td>${r.HorasPromedioPrimeraAtencion != null ? `${r.HorasPromedioPrimeraAtencion}h` : "—"}</td>
        <td><span class="badge ${claseBadge}">${pct != null ? `${pct}%` : "Sin datos"}</span></td>
      </tr>
    `;
      })
      .join("");
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------------------------------------------------------------
   Campañas: antigüedad desde creación + % de avance real
--------------------------------------------------------------- */
async function renderCampaniasResumen() {
  const contenedor = document.getElementById("campaniasResumenLista");
  try {
    const campanias = await DashboardAPI.campaniasResumen();

    if (campanias.length === 0) {
      contenedor.innerHTML = `<p class="muted-text">Aún no tienes campañas creadas. Puedes crear una desde "Encuestas & preguntas" al editar una encuesta.</p>`;
      return;
    }

    contenedor.innerHTML = campanias
      .map(
        (c) => `
      <div class="campania-row">
        <div class="campania-nombre">
          <strong>${c.Nombre}</strong>
          <span>${c.CodigoCampania} · ${c.TotalEncuestas} encuesta(s)</span>
        </div>
        <div class="campania-antiguedad">${c.AntiguedadDias} día(s)</div>
        <div>
          <div class="campania-avance-bar"><div class="campania-avance-fill" style="width:${c.PorcentajeAvance}%"></div></div>
          <div class="campania-avance-pct">${c.PorcentajeAvance}% completado</div>
        </div>
        <div class="campania-conteo">
          <b>${c.Completadas}</b> completadas · <b>${c.Pendientes}</b> pendientes
        </div>
      </div>
    `
      )
      .join("");
  } catch (err) {
    contenedor.innerHTML = `<p class="muted-text" style="color:var(--danger)">${err.message}</p>`;
  }
}
