/* ============================================================
   encuestas.js — constructor de encuestas contra la API real
   (antes usaba DB.surveys en memoria)
============================================================ */

let currentSurvey = null;     // encuesta que se está editando en el builder
let tmpIdCounter = 0;          // ids temporales para preguntas nuevas aún no guardadas
let campaniasCache = [];

document.addEventListener("DOMContentLoaded", () => {
  cargarListaEncuestas();
  document.getElementById("surveySearch").addEventListener("input", () => renderSurveyGrid(surveysCache));
  document.getElementById("btnNewSurvey").addEventListener("click", crearYAbrirEncuesta);
  document.getElementById("btnBackToSurveys").addEventListener("click", closeBuilder);
  document.getElementById("btnAddQuestion").addEventListener("click", () => addQuestion());
  document.getElementById("btnSaveSurvey").addEventListener("click", saveSurvey);

  document.getElementById("surveyTitleInput").addEventListener("input", (e) => {
    if (currentSurvey) currentSurvey.title = e.target.value;
  });
  document.getElementById("surveyDescInput").addEventListener("input", (e) => {
    if (currentSurvey) currentSurvey.description = e.target.value;
  });
  document.getElementById("cfgAudio").addEventListener("change", (e) => {
    if (currentSurvey) currentSurvey.requiereAudio = e.target.checked;
  });
  document.getElementById("cfgGeo").addEventListener("change", (e) => {
    if (currentSurvey) currentSurvey.requiereGeolocacion = e.target.checked;
  });
  document.getElementById("surveyCampaniaSelect").addEventListener("change", (e) => {
    const box = document.getElementById("nuevaCampaniaBox");
    if (e.target.value === "__nueva__") {
      box.hidden = false;
      return;
    }
    box.hidden = true;
    if (currentSurvey) currentSurvey.campaniaId = e.target.value || null;
  });
  document.getElementById("btnCrearCampania").addEventListener("click", crearCampaniaRapida);
});

async function cargarCampanias() {
  try {
    campaniasCache = await CampaniasAPI.listar();
  } catch (err) {
    showToast(err.message);
  }
}

function poblarSelectCampanias(campaniaIdSeleccionada) {
  const sel = document.getElementById("surveyCampaniaSelect");
  sel.innerHTML =
    `<option value="">Sin campaña</option>` +
    campaniasCache.map((c) => `<option value="${c.CampaniaId}" ${String(c.CampaniaId) === String(campaniaIdSeleccionada) ? "selected" : ""}>${c.Nombre} (${c.CodigoCampania})</option>`).join("") +
    `<option value="__nueva__">+ Nueva campaña…</option>`;
  document.getElementById("nuevaCampaniaBox").hidden = true;
}

async function crearCampaniaRapida() {
  const codigoCampania = document.getElementById("nuevaCampaniaCodigo").value.trim();
  const nombre = document.getElementById("nuevaCampaniaNombre").value.trim();
  if (!codigoCampania || !nombre) {
    showToast("Completa código y nombre de la campaña");
    return;
  }
  try {
    const { campaniaId } = await CampaniasAPI.crear({ codigoCampania, nombre });
    await cargarCampanias();
    poblarSelectCampanias(campaniaId);
    document.getElementById("surveyCampaniaSelect").value = campaniaId;
    if (currentSurvey) currentSurvey.campaniaId = campaniaId;
    document.getElementById("nuevaCampaniaCodigo").value = "";
    document.getElementById("nuevaCampaniaNombre").value = "";
    showToast("Campaña creada");
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------------------------------------------------------------
   LISTA DE ENCUESTAS
--------------------------------------------------------------- */
let surveysCache = [];

async function cargarListaEncuestas() {
  try {
    surveysCache = await EncuestasAPI.listar();
    renderSurveyGrid(surveysCache);
  } catch (err) {
    showToast(err.message);
  }
}

function renderSurveyGrid(lista) {
  const q = (document.getElementById("surveySearch").value || "").toLowerCase();
  const grid = document.getElementById("surveyGrid");
  const filtered = lista.filter(
    (s) => s.Titulo.toLowerCase().includes(q) || s.EncuestaId.toLowerCase().includes(q)
  );

  grid.innerHTML =
    filtered
      .map(
        (s) => `
    <div class="survey-card" data-open="${s.EncuestaId}">
      <div class="survey-card-top">
        <span class="survey-card-id">${s.EncuestaId}</span>
        <span class="badge ${s.Estado === "Activa" ? "ok" : s.Estado === "Borrador" ? "pending" : "off"}">${s.Estado}</span>
      </div>
      <h4>${s.Titulo}</h4>
      <p>${s.Descripcion || "Sin descripción"}</p>
      <div class="survey-card-meta">
        <span>${s.TotalPreguntas} preguntas</span>
        <span>${s.TotalRespuestas} respuestas</span>
      </div>
      <div class="survey-card-actions">
        <button class="btn-ghost survey-card-del" data-delete-encuesta="${s.EncuestaId}" data-titulo="${escapeHtml(s.Titulo)}">
          ${iconTrash()} Eliminar
        </button>
      </div>
    </div>
  `
      )
      .join("") || `<p class="muted-text">No se encontraron encuestas.</p>`;

  grid.querySelectorAll("[data-open]").forEach((card) => {
    card.addEventListener("click", () => openBuilder(card.dataset.open));
  });

  grid.querySelectorAll("[data-delete-encuesta]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const encuestaId = btn.dataset.deleteEncuesta;
      const titulo = btn.dataset.titulo;
      askDelete(`¿Eliminar la plantilla "${titulo}" (${encuestaId})? Esta acción no se puede deshacer.`, async () => {
        try {
          const resultado = await EncuestasAPI.eliminar(encuestaId);
          showToast(resultado.archivada ? resultado.mensaje : "Encuesta eliminada");
          cargarListaEncuestas();
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  });
}

/* ---------------------------------------------------------------
   CREAR / ABRIR / CERRAR EL CONSTRUCTOR
--------------------------------------------------------------- */
async function crearYAbrirEncuesta() {
  try {
    const { encuestaId } = await EncuestasAPI.crear({
      titulo: "Nueva encuesta",
      descripcion: "",
      requiereAudio: true,
      requiereGeolocacion: true,
    });
    await openBuilder(encuestaId);
    await cargarListaEncuestas();
  } catch (err) {
    showToast(err.message);
  }
}

async function openBuilder(encuestaId) {
  try {
    const data = await EncuestasAPI.detalle(encuestaId);
    currentSurvey = mapEncuestaDetalleToLocal(data);

    document.getElementById("surveyListPanel").hidden = true;
    document.getElementById("surveyBuilderPanel").hidden = false;
    document.getElementById("surveyTitleInput").value = currentSurvey.title;
    document.getElementById("surveyDescInput").value = currentSurvey.description;
    document.getElementById("surveyIdChip").textContent = currentSurvey.id;
    document.getElementById("cfgAudio").checked = currentSurvey.requiereAudio;
    document.getElementById("cfgGeo").checked = currentSurvey.requiereGeolocacion;

    await cargarCampanias();
    poblarSelectCampanias(currentSurvey.campaniaId);
    await cargarChecklistEncuestadores(currentSurvey.id);

    renderQuestions();
  } catch (err) {
    showToast(err.message);
  }
}

function closeBuilder() {
  document.getElementById("surveyListPanel").hidden = false;
  document.getElementById("surveyBuilderPanel").hidden = true;
  currentSurvey = null;
  cargarListaEncuestas();
}

async function saveSurvey() {
  if (!currentSurvey.title.trim()) {
    showToast("Ponle un título a la encuesta");
    return;
  }

  try {
    await EncuestasAPI.guardar(currentSurvey.id, {
      titulo: currentSurvey.title,
      descripcion: currentSurvey.description,
      requiereAudio: currentSurvey.requiereAudio,
      requiereGeolocacion: currentSurvey.requiereGeolocacion,
      campaniaId: currentSurvey.campaniaId || null,
      preguntas: currentSurvey.questions,
    });

    if (currentSurvey.questions.length > 0) {
      await EncuestasAPI.publicar(currentSurvey.id);
    }

    await guardarAsignacionesEncuestadores(currentSurvey.id);

    showToast("Encuesta guardada");
    closeBuilder();
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------------------------------------------------------------
   ASIGNACIÓN DE ENCUESTADORES DESDE EL PROPIO CONSTRUCTOR
   (necesario porque el Supervisor no tiene acceso a Usuarios)
--------------------------------------------------------------- */
let encuestadoresCache = [];
let asignacionesOriginalesBuilder = new Map(); // AsesorId -> {AsignacionId, Estado}

async function cargarChecklistEncuestadores(encuestaId) {
  const contenedor = document.getElementById("builderEncuestadoresLista");
  contenedor.innerHTML = `<p class="muted-text" style="font-size:0.8rem;">Cargando encuestadores…</p>`;
  asignacionesOriginalesBuilder = new Map();

  try {
    if (encuestadoresCache.length === 0) {
      encuestadoresCache = await AsignacionesAPI.listarEncuestadores();
    }

    const asignaciones = await AsignacionesAPI.porEncuesta(encuestaId);
    asignaciones.forEach((a) => asignacionesOriginalesBuilder.set(a.AsesorId, a));

    if (encuestadoresCache.length === 0) {
      contenedor.innerHTML = `<p class="muted-text" style="font-size:0.8rem;">No hay encuestadores registrados todavía. Créalos desde "Usuarios".</p>`;
      return;
    }

    contenedor.innerHTML = encuestadoresCache
      .map((u) => {
        const asignacion = asignacionesOriginalesBuilder.get(u.UsuarioId);
        const marcada = !!asignacion;
        const enCurso = asignacion && asignacion.Estado !== "Pendiente";
        return `
        <label class="checklist-item" title="${enCurso ? "Ya tiene entrevistas o actividad — al desmarcar se cierra la campaña" : ""}">
          <input type="checkbox" data-encuestador-id="${u.UsuarioId}" ${marcada ? "checked" : ""}>
          <span>${u.NombreCompleto}</span>
          <span class="checklist-item-id">${u.Correo}${enCurso ? " · en curso" : ""}</span>
        </label>`;
      })
      .join("");
  } catch (err) {
    contenedor.innerHTML = `<p class="muted-text" style="font-size:0.8rem;color:var(--danger)">${err.message}</p>`;
  }
}

async function guardarAsignacionesEncuestadores(encuestaId) {
  const checkboxes = document.querySelectorAll("#builderEncuestadoresLista input[data-encuestador-id]");
  const nuevosAsesorIds = [];

  for (const cb of checkboxes) {
    const asesorId = Number(cb.dataset.encuestadorId);
    const estabaMarcada = asignacionesOriginalesBuilder.has(asesorId);
    const marcadaAhora = cb.checked;

    if (marcadaAhora && !estabaMarcada) {
      nuevosAsesorIds.push(asesorId);
    } else if (!marcadaAhora && estabaMarcada) {
      const asignacion = asignacionesOriginalesBuilder.get(asesorId);
      try {
        if (asignacion.Estado === "Pendiente") {
          await AsignacionesAPI.eliminar(asignacion.AsignacionId);
        } else {
          // ya tiene actividad (EnCurso/Finalizada): no se borra, se cierra
          await AsignacionesAPI.finalizar(asignacion.AsignacionId);
        }
      } catch (err) {
        showToast(`No se pudo actualizar a un encuestador: ${err.message}`);
      }
    }
  }

  if (nuevosAsesorIds.length > 0) {
    try {
      await AsignacionesAPI.asignarMasivo({ encuestaId, asesorIds: nuevosAsesorIds });
    } catch (err) {
      showToast(`No se pudo asignar a algunos encuestadores: ${err.message}`);
    }
  }
}

/* ---------------------------------------------------------------
   MAPEO API <-> ESTADO LOCAL DEL CONSTRUCTOR
--------------------------------------------------------------- */
function mapEncuestaDetalleToLocal(data) {
  return {
    id: data.EncuestaId,
    title: data.Titulo,
    description: data.Descripcion || "",
    status: data.Estado,
    requiereAudio: !!data.RequiereAudio,
    requiereGeolocacion: !!data.RequiereGeolocacion,
    campaniaId: data.CampaniaId ?? null,
    questions: (data.preguntas || [])
      .slice()
      .sort((a, b) => a.Orden - b.Orden)
      .map(mapPreguntaFromApi),
  };
}

function mapPreguntaFromApi(p) {
  let config = {};
  try {
    config = p.ConfiguracionJSON ? JSON.parse(p.ConfiguracionJSON) : {};
  } catch {
    config = {};
  }

  const opciones = (p.opciones || [])
    .slice()
    .sort((a, b) => a.Orden - b.Orden)
    .map((o) => o.Texto);

  let skipLogic = null;
  if (p.saltos && p.saltos.length > 0) {
    const salto = p.saltos[0];
    const opcionOrigen = (p.opciones || []).find((o) => o.OpcionId === salto.OpcionDisparadoraId);
    skipLogic = {
      fromOption: opcionOrigen ? opcionOrigen.Texto : opciones[0] || "",
      target: salto.PreguntaDestinoId ? String(salto.PreguntaDestinoId) : "",
    };
  }

  return {
    id: String(p.PreguntaId),
    type: p.Tipo,
    title: p.TituloPregunta || "",
    required: !!p.Obligatoria,
    randomize: !!p.Aleatorizar,
    requiereEvidencia: !!p.RequiereEvidencia,
    options: opciones.length ? opciones : ["Opción 1", "Opción 2"],
    maxChars: config.maxChars ?? 200,
    ratingStyle: config.ratingStyle ?? "estrellas",
    ratingMax: config.ratingMax ?? 5,
    maxFileSizeMB: config.maxFileSizeMB ?? 10,
    allowedExtensions: config.allowedExtensions ?? "pdf,jpg,png",
    skipLogic,
  };
}

/* ---------------------------------------------------------------
   PREGUNTAS (mismo motor de UI de antes, ahora sobre currentSurvey)
--------------------------------------------------------------- */
function addQuestion(type = "corta") {
  tmpIdCounter++;
  currentSurvey.questions.push({
    id: `tmp-${tmpIdCounter}`,
    type,
    title: "",
    required: false,
    randomize: false,
    options: ["Opción 1", "Opción 2"],
    maxChars: 200,
    ratingStyle: "estrellas",
    ratingMax: 5,
    maxFileSizeMB: 10,
    allowedExtensions: "pdf,jpg,png",
    requiereEvidencia: false,
    skipLogic: null,
  });
  renderQuestions();
}

function renderQuestions() {
  const wrap = document.getElementById("builderQuestions");

  if (!currentSurvey.questions.length) {
    wrap.innerHTML = `<p class="muted-text">Esta encuesta aún no tiene preguntas. Usa "Agregar pregunta" en el panel derecho.</p>`;
    return;
  }

  wrap.innerHTML = currentSurvey.questions.map((q, i) => questionCardHTML(q, i, currentSurvey)).join("");
  bindQuestionEvents(currentSurvey);
}

function questionCardHTML(q, index, survey) {
  return `
  <div class="question-card" data-qid="${q.id}">
    <div class="question-card-head">
      <div class="question-index">${index + 1}</div>
      <input class="question-title-input" data-field="title" placeholder="Escribe la pregunta…" value="${escapeHtml(q.title)}">
      <select class="question-type-select" data-field="type">
        ${QUESTION_TYPES.map((t) => `<option value="${t.value}" ${t.value === q.type ? "selected" : ""}>${t.label}</option>`).join("")}
      </select>
      <div class="question-actions">
        <button data-dup title="Duplicar pregunta">${iconDup()}</button>
        <button data-del class="danger" title="Eliminar pregunta">${iconTrash()}</button>
      </div>
    </div>

    <div class="question-body">
      ${questionBodyHTML(q)}
    </div>

    <div class="question-footer">
      <label class="footer-check"><input type="checkbox" data-field="required" ${q.required ? "checked" : ""}> Pregunta obligatoria</label>
      ${
        ["lista", "opcion_multiple", "casillas"].includes(q.type)
          ? `
        <label class="footer-check"><input type="checkbox" data-field="randomize" ${q.randomize ? "checked" : ""}> Ordenar opciones aleatoriamente</label>
      `
          : ""
      }
      <label class="footer-check"><input type="checkbox" data-field="requiereEvidencia" ${q.requiereEvidencia ? "checked" : ""}> Requiere evidencia (foto, máx. 60MB)</label>
      <label class="footer-check"><input type="checkbox" data-toggle-skip ${q.skipLogic ? "checked" : ""}> Salto condicional (jalar respuesta de otra pregunta)</label>
    </div>

    ${q.skipLogic ? skipLogicHTML(q, survey) : ""}
  </div>`;
}

function questionBodyHTML(q) {
  switch (q.type) {
    case "corta":
      return `
        <input type="text" disabled placeholder="El encuestado escribirá una respuesta breve (una línea) aquí" style="width:100%;border:1px dashed var(--border-color);border-radius:8px;padding:10px;background:var(--bg-app);font-size:0.85rem;color:var(--text-secondary)">
        <div class="field-hint">
          Límite de caracteres:
          <input type="number" data-field="maxChars" value="${q.maxChars || 200}" style="width:70px;padding:2px 6px;border:1px solid var(--border-color);border-radius:6px;">
        </div>`;

    case "parrafo":
      return `
        <textarea disabled rows="3" placeholder="El encuestado escribirá una respuesta larga (varias líneas) aquí" style="width:100%;border:1px dashed var(--border-color);border-radius:8px;padding:10px;background:var(--bg-app);font-size:0.85rem;color:var(--text-secondary);resize:none;font-family:inherit"></textarea>
        <div class="field-hint">
          Límite de caracteres:
          <input type="number" data-field="maxChars" value="${q.maxChars || 1000}" style="width:80px;padding:2px 6px;border:1px solid var(--border-color);border-radius:6px;">
        </div>`;

    case "lista":
    case "opcion_multiple":
    case "casillas":
      return `
        <div class="options-list">
          ${q.options
            .map(
              (opt, i) => `
            <div class="option-row" data-opt-index="${i}">
              <span style="width:16px;color:var(--text-secondary);font-size:0.75rem">${q.type === "casillas" ? "☐" : q.type === "lista" ? i + 1 + "." : "○"}</span>
              <input type="text" data-opt value="${escapeHtml(opt)}" placeholder="Opción ${i + 1}">
              <button class="opt-remove" data-opt-remove title="Quitar">&times;</button>
            </div>
          `
            )
            .join("")}
        </div>
        <button class="add-option-btn" data-add-opt>+ Agregar opción</button>
        <div class="field-hint">
          ${
            q.type === "opcion_multiple"
              ? "El encuestado elige una sola opción."
              : q.type === "casillas"
              ? "El encuestado puede elegir varias opciones."
              : "El encuestado elige una opción de la lista desplegable."
          }
        </div>`;

    case "calificacion":
      return `
        <div class="scale-config">
          Tipo:
          <select data-field="ratingStyle">
            <option value="estrellas" ${q.ratingStyle === "estrellas" ? "selected" : ""}>Estrellas</option>
            <option value="numero" ${q.ratingStyle === "numero" ? "selected" : ""}>Número</option>
          </select>
          Máximo:
          <select data-field="ratingMax">
            ${[3, 4, 5, 7, 10].map((n) => `<option value="${n}" ${(q.ratingMax || 5) === n ? "selected" : ""}>${n}</option>`).join("")}
          </select>
        </div>
        <div class="field-hint" style="font-size:0.95rem;letter-spacing:2px;color:var(--accent-color)">
          Vista previa: ${
            q.ratingStyle === "numero"
              ? Array.from({ length: q.ratingMax || 5 }, (_, i) => i + 1).join("&nbsp;&nbsp;")
              : "★".repeat(q.ratingMax || 5)
          }
        </div>`;

    case "fecha":
      return `<input type="date" disabled style="padding:10px;border:1px dashed var(--border-color);border-radius:8px;background:var(--bg-app)">`;

    case "archivo":
      return `
        <div style="border:1.5px dashed var(--border-color);border-radius:8px;padding:16px;text-align:center;color:var(--text-secondary);font-size:0.82rem;background:var(--bg-app)">📎 Zona de carga de archivos (el encuestado adjuntará su archivo aquí)</div>
        <div class="field-hint" style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;">
          <span>Tamaño máximo (MB):
            <input type="number" min="1" data-field="maxFileSizeMB" value="${q.maxFileSizeMB || 10}" style="width:60px;padding:2px 6px;border:1px solid var(--border-color);border-radius:6px;">
          </span>
          <span>Extensiones permitidas:
            <input type="text" data-field="allowedExtensions" value="${q.allowedExtensions || "pdf,jpg,png"}" placeholder="pdf,jpg,png" style="width:130px;padding:2px 6px;border:1px solid var(--border-color);border-radius:6px;">
          </span>
        </div>`;

    default:
      return "";
  }
}

function skipLogicHTML(q, survey) {
  const otherQuestions = survey.questions.filter((x) => x.id !== q.id);
  return `
  <div class="skip-logic-box">
    <span>Si respondió</span>
    <select data-skip-option>
      ${(q.options || []).map((o) => `<option ${q.skipLogic?.fromOption === o ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}
    </select>
    <span>→ formular a continuación una pregunta que mencione esa opción, ej. en</span>
    <select data-skip-target>
      <option value="">(selecciona pregunta destino, o deja vacío para finalizar la encuesta)</option>
      ${otherQuestions.map((o) => `<option value="${o.id}" ${q.skipLogic?.target === o.id ? "selected" : ""}>${o.title || "(sin título)"}</option>`).join("")}
    </select>
  </div>`;
}

function bindQuestionEvents(survey) {
  document.querySelectorAll(".question-card").forEach((card) => {
    const qid = card.dataset.qid;
    const q = survey.questions.find((x) => x.id === qid);

    card.querySelectorAll("[data-field]").forEach((el) => {
      el.addEventListener("input", () => {
        const field = el.dataset.field;
        let val = el.value;
        if (el.type === "checkbox") val = el.checked;
        if (el.type === "number" || field === "ratingMax") val = Number(val);
        q[field] = val;
        if (field === "type" || field === "ratingStyle" || field === "ratingMax") renderQuestions();
      });
    });

    card.querySelectorAll("[data-opt]").forEach((el, i) => {
      el.addEventListener("input", () => {
        q.options[i] = el.value;
      });
    });

    card.querySelectorAll("[data-opt-remove]").forEach((btn, i) => {
      btn.addEventListener("click", () => {
        q.options.splice(i, 1);
        renderQuestions();
      });
    });

    const addOptBtn = card.querySelector("[data-add-opt]");
    if (addOptBtn)
      addOptBtn.addEventListener("click", () => {
        q.options.push(`Opción ${q.options.length + 1}`);
        renderQuestions();
      });

    const dupBtn = card.querySelector("[data-dup]");
    dupBtn.addEventListener("click", () => {
      tmpIdCounter++;
      const copy = JSON.parse(JSON.stringify(q));
      copy.id = `tmp-${tmpIdCounter}`;
      copy.title = copy.title ? `${copy.title} (copia)` : "";
      const idx = survey.questions.findIndex((x) => x.id === qid);
      survey.questions.splice(idx + 1, 0, copy);
      renderQuestions();
    });

    const delBtn = card.querySelector("[data-del]");
    delBtn.addEventListener("click", () => {
      askDelete("¿Eliminar esta pregunta de la encuesta?", () => {
        survey.questions = survey.questions.filter((x) => x.id !== qid);
        renderQuestions();
      });
    });

    const skipToggle = card.querySelector("[data-toggle-skip]");
    skipToggle.addEventListener("change", () => {
      q.skipLogic = skipToggle.checked ? { fromOption: (q.options && q.options[0]) || "", target: "" } : null;
      renderQuestions();
    });

    const skipOption = card.querySelector("[data-skip-option]");
    if (skipOption)
      skipOption.addEventListener("change", () => {
        q.skipLogic.fromOption = skipOption.value;
      });

    const skipTarget = card.querySelector("[data-skip-target]");
    if (skipTarget)
      skipTarget.addEventListener("change", () => {
        q.skipLogic.target = skipTarget.value;
      });
  });
}
