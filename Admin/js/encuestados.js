/* ============================================================
   encuestados.js — repositorio de evidencias (solo lectura)
   contra la API real. Los registros los genera el Asesor al
   enviar la encuesta — el admin no crea/borra desde aquí.
============================================================ */

let evidenciasCache = [];
let encuestasParaFiltro = [];

document.addEventListener("DOMContentLoaded", async () => {
  await cargarFiltroEncuestas();
  await cargarEvidencias();

  document.getElementById("respSearch").addEventListener("input", renderRespondents);
  document.getElementById("respSurveyFilter").addEventListener("change", () => cargarEvidencias());
  document.getElementById("btnExportarExcel").addEventListener("click", exportarExcel);
  document.getElementById("btnCerrarReproductor").addEventListener("click", () => {
    const player = document.getElementById("reproductorAudio");
    player.pause();
    player.src = "";
    document.getElementById("audioPlayerBar").hidden = true;
  });

  document.querySelectorAll(".vista-tab").forEach((tab) => {
    tab.addEventListener("click", () => cambiarVista(tab.dataset.vista));
  });

  // si venimos del dashboard con ?vista=pendientes, abre esa pestaña directo
  const params = new URLSearchParams(window.location.search);
  if (params.get("vista") === "pendientes") {
    cambiarVista("pendientes");
  }
});

function cambiarVista(vista) {
  document.querySelectorAll(".vista-tab").forEach((t) => t.classList.toggle("active", t.dataset.vista === vista));
  document.getElementById("vistaRespuestas").hidden = vista !== "respuestas";
  document.getElementById("vistaPendientes").hidden = vista !== "pendientes";
  if (vista === "pendientes") cargarPendientes();
}

async function cargarPendientes() {
  const body = document.getElementById("pendientesTableBody");
  try {
    const pendientes = await AsignacionesAPI.pendientesGlobal();
    document.getElementById("pendientesEmpty").hidden = pendientes.length !== 0;

    body.innerHTML = pendientes
      .map(
        (p) => `
      <tr>
        <td><span class="badge info">${p.EncuestaId}</span></td>
        <td>${p.TituloEncuesta}</td>
        <td>${p.Asesor}</td>
        <td>${p.CorreoAsesor}</td>
        <td>${new Date(p.FechaAsignacion).toLocaleString("es-PE")}</td>
        <td><span class="badge pending">${p.Estado === "EnCurso" ? "En curso, sin respuestas aún" : "Sin empezar"}</span></td>
      </tr>
    `
      )
      .join("");
  } catch (err) {
    showToast(err.message);
  }
}

async function exportarExcel() {
  const btn = document.getElementById("btnExportarExcel");
  const textoOriginal = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Generando…";
  try {
    const encuestaId = document.getElementById("respSurveyFilter").value;
    await EvidenciasAPI.exportarExcel(encuestaId || undefined);
    showToast("Excel descargado");
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = textoOriginal;
  }
}

async function cargarFiltroEncuestas() {
  try {
    encuestasParaFiltro = await EncuestasAPI.listar();
    const sel = document.getElementById("respSurveyFilter");
    sel.innerHTML =
      `<option value="">Todas las encuestas</option>` +
      encuestasParaFiltro.map((s) => `<option value="${s.EncuestaId}">${s.Titulo}</option>`).join("");
  } catch (err) {
    showToast(err.message);
  }
}

async function cargarEvidencias() {
  try {
    const encuestaId = document.getElementById("respSurveyFilter").value;
    evidenciasCache = await EvidenciasAPI.listar(encuestaId || undefined);
    renderRespondents();
  } catch (err) {
    showToast(err.message);
  }
}

function renderRespondents() {
  const q = (document.getElementById("respSearch").value || "").toLowerCase();
  const body = document.getElementById("respTableBody");

  const filtered = evidenciasCache.filter(
    (r) =>
      (r.EncuestaId || "").toLowerCase().includes(q) ||
      (r.CorreoAsesor || "").toLowerCase().includes(q) ||
      (r.NombreEncuestado || "").toLowerCase().includes(q) ||
      (r.DNIEncuestado || "").toLowerCase().includes(q)
  );

  document.getElementById("respEmpty").hidden = filtered.length !== 0;

  body.innerHTML = filtered
    .map((r) => {
      const ubicacion = r.Distrito
        ? [r.Distrito, r.Provincia, r.Departamento].filter(Boolean).join(", ")
        : r.UbicacionLat != null
        ? `${r.UbicacionLat}, ${r.UbicacionLng}`
        : "No disponible";
      const tieneAudio = r.TieneAudio > 0;
      return `
    <tr>
      <td><span class="badge info">${r.EncuestaId}</span></td>
      <td>${r.NombreEncuestado || "—"}${r.DNIEncuestado ? ` <span class="muted-text" style="font-size:0.75rem">(${r.DNIEncuestado})</span>` : ""}</td>
      <td>${r.CorreoAsesor}</td>
      <td>${r.FechaHoraFin ? new Date(r.FechaHoraFin).toLocaleString("es-PE") : "—"}</td>
      <td>${ubicacion}</td>
      <td>${
        tieneAudio
          ? `<button class="audio-chip" data-play="${r.RespuestaEncuestaId}">${iconPlay()} Reproducir</button>`
          : `<span class="muted-text" style="font-size:0.78rem">Sin audio</span>`
      }${r.TotalAdjuntos > 0 ? ` <span class="tag" title="Archivos adjuntos">${r.TotalAdjuntos} ${iconPaperclip()}</span>` : ""}</td>
      <td><span class="badge ${r.Estado === "Completada" ? "ok" : "pending"}">${r.Estado}</span></td>
      <td>${badgeAuditoria(r.EstadoAuditoria)}</td>
      <td>
        <div class="row-actions">
          <button data-view-resp="${r.RespuestaEncuestaId}" title="Ver detalle">${iconEye()}</button>
          <button data-del-resp="${r.RespuestaEncuestaId}" class="danger" title="Eliminar registro">${iconTrash()}</button>
        </div>
      </td>
    </tr>
  `;
    })
    .join("");

  body.querySelectorAll("[data-play]").forEach((b) => b.addEventListener("click", () => reproducirAudio(b.dataset.play)));
  body.querySelectorAll("[data-view-resp]").forEach((b) =>
    b.addEventListener("click", () => openRespModal(b.dataset.viewResp))
  );
  body.querySelectorAll("[data-del-resp]").forEach((b) =>
    b.addEventListener("click", () => {
      askDelete("¿Eliminar este registro por completo? Esta acción no se puede deshacer.", async () => {
        try {
          await EvidenciasAPI.eliminar(b.dataset.delResp);
          showToast("Registro eliminado");
          cargarEvidencias();
        } catch (err) {
          showToast(err.message);
        }
      });
    })
  );
}

function badgeAuditoria(estado) {
  if (!estado) return `<span class="badge info">Sin calificar</span>`;
  const clase = estado === "Efectiva" ? "ok" : estado === "No efectiva" ? "off" : "pending";
  return `<span class="badge ${clase}">${estado}</span>`;
}

async function reproducirAudio(respuestaId) {
  try {
    const detalle = await EvidenciasAPI.detalle(respuestaId);
    const audioEvidencia = (detalle.evidencias || []).find((e) => e.TipoArchivo === "AudioControl");

    if (!audioEvidencia || !audioEvidencia.url) {
      showToast("No se encontró el archivo de audio para esta respuesta.");
      return;
    }

    const player = document.getElementById("reproductorAudio");
    player.src = audioEvidencia.url;
    document.getElementById("audioPlayerLabel").textContent = respuestaId;
    document.getElementById("audioPlayerBar").hidden = false;
    player.play().catch(() => showToast("No se pudo reproducir automáticamente — usa el botón ▶ del reproductor."));
  } catch (err) {
    showToast(err.message);
  }
}

async function openRespModal(respuestaId) {
  try {
    const r = await EvidenciasAPI.detalle(respuestaId);

    const detallesHtml = (r.detalles || [])
      .map(
        (d) => `
      <div class="detail-row"><span>${d.TituloPregunta}</span><span>${d.ValorTexto ?? d.ValorNumero ?? d.ValorFecha ?? "—"}</span></div>
    `
      )
      .join("");

    const tituloPorPregunta = {};
    (r.detalles || []).forEach((d) => (tituloPorPregunta[d.PreguntaId] = d.TituloPregunta));

    const evidenciasHtml = (r.evidencias || [])
      .map((e) => {
        const nombre = e.NombreOriginal || "";
        const ext = nombre.split(".").pop().toLowerCase();
        const esImagen = ["jpg", "jpeg", "png", "gif", "webp"].includes(ext);
        const esAudio = e.TipoArchivo === "AudioControl";
        const preguntaTitulo = e.PreguntaId ? tituloPorPregunta[e.PreguntaId] : null;
        const icono = esAudio ? iconMic() : iconPaperclip();
        const etiqueta = esAudio ? "Audio de control" : nombre || "Adjunto";

        return `
      <div class="evidencia-item">
        <div class="evidencia-item-head">
          <span class="evidencia-item-label">${icono} ${etiqueta}</span>
          <a href="${e.url}" download="${nombre}" target="_blank" rel="noopener" class="link-btn">Descargar</a>
        </div>
        ${preguntaTitulo ? `<p class="field-hint" style="margin:2px 0 0;">Pregunta: ${preguntaTitulo}</p>` : ""}
        ${esImagen ? `<img src="${e.url}" alt="${nombre}" class="evidencia-thumb">` : ""}
        ${esAudio ? `<audio src="${e.url}" controls style="width:100%;margin-top:6px;"></audio>` : ""}
      </div>`;
      })
      .join("");

    document.getElementById("respModalBody").innerHTML = `
      <div class="detail-row"><span>ID registro</span><span>${r.RespuestaEncuestaId}</span></div>
      <div class="detail-row"><span>Encuestado</span><span>${r.NombreEncuestado || "—"}</span></div>
      <div class="detail-row"><span>DNI</span><span>${r.DNIEncuestado || "—"}</span></div>
      <div class="detail-row"><span>Correo del asesor</span><span>${r.CorreoAsesor}</span></div>
      <div class="detail-row"><span>Fecha / hora de inicio</span><span>${r.FechaHoraInicio ? new Date(r.FechaHoraInicio).toLocaleString("es-PE") : "—"}</span></div>
      <div class="detail-row"><span>Fecha / hora de envío</span><span>${new Date(r.FechaHoraFin).toLocaleString("es-PE")}</span></div>
      <div class="detail-row"><span>Departamento</span><span>${r.Departamento || "—"}</span></div>
      <div class="detail-row"><span>Provincia</span><span>${r.Provincia || "—"}</span></div>
      <div class="detail-row"><span>Distrito</span><span>${r.Distrito || "—"}</span></div>
      <div class="detail-row"><span>Coordenadas</span><span>${r.UbicacionLat ?? "—"}, ${r.UbicacionLng ?? "—"}</span></div>
      <div class="detail-row"><span>Estado</span><span>${r.Estado}</span></div>

      <h4 style="margin:14px 0 6px;font-size:0.85rem;color:var(--primary-color)">Calificación de la entrevista</h4>
      <div style="display:flex;gap:10px;align-items:center;">
        <select id="selectEstadoAuditoria" style="flex:1;padding:8px;border:1px solid var(--border-color);border-radius:6px;">
          <option value="">Sin calificar</option>
          <option value="Efectiva" ${r.EstadoAuditoria === "Efectiva" ? "selected" : ""}>Efectiva</option>
          <option value="No efectiva" ${r.EstadoAuditoria === "No efectiva" ? "selected" : ""}>No efectiva</option>
          <option value="Fuera de cuota" ${r.EstadoAuditoria === "Fuera de cuota" ? "selected" : ""}>Fuera de cuota</option>
          <option value="No verificada" ${r.EstadoAuditoria === "No verificada" ? "selected" : ""}>No verificada</option>
        </select>
        <button class="btn-primary" id="btnGuardarAuditoria" style="margin-top:0;">Guardar</button>
      </div>

      ${detallesHtml ? `<h4 style="margin:14px 0 6px;font-size:0.85rem;color:var(--primary-color)">Respuestas</h4>${detallesHtml}` : ""}
      ${evidenciasHtml ? `<h4 style="margin:14px 0 6px;font-size:0.85rem;color:var(--primary-color)">Evidencias</h4>${evidenciasHtml}` : ""}
    `;

    document.getElementById("btnGuardarAuditoria").addEventListener("click", async () => {
      const estado = document.getElementById("selectEstadoAuditoria").value;
      if (!estado) {
        showToast("Selecciona una calificación.");
        return;
      }
      try {
        await EvidenciasAPI.actualizarEstadoAuditoria(respuestaId, estado);
        showToast("Calificación guardada");
        closeModal("respModal");
        cargarEvidencias();
      } catch (err) {
        showToast(err.message);
      }
    });

    openModal("respModal");
  } catch (err) {
    showToast(err.message);
  }
}
