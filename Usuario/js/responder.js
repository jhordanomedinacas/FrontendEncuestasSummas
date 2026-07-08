/* ============================================================
   responder.js — Vista Asesor: captura de encuesta
   Hard constraints (GPS + audio obligatorios) + asistente de
   preguntas con saltos condicionales + envío multipart.
============================================================ */

const params = new URLSearchParams(window.location.search);
const asignacionId = params.get("asignacionId");
const encuestaId = params.get("encuestaId");

let encuesta = null;
let preguntas = [];              // ordenadas por Orden, con opciones/saltos ya parseados
let indiceActual = 0;
let historialVisitado = [];      // pila de índices para "Anterior" (soporta saltos no lineales)
let respuestasMap = {};          // PreguntaId -> { preguntaId, valorTexto, opcionId, opcionesIds, valorNumero, valorFecha }
let archivosParaSubir = {};      // PreguntaId -> File real (para preguntas tipo "archivo")
let evidenciaParaSubir = {};     // PreguntaId -> File (foto de evidencia, independiente del tipo de pregunta)

let geoOk = false;
let audioOk = false;
let geoWatchId = null;
let ultimaLat = null;
let ultimaLng = null;
let ultimoDepartamento = null;
let ultimaProvincia = null;
let ultimoDistrito = null;
let mediaRecorder = null;
let audioChunks = [];
let audioBlobFinal = null;
let fechaHoraInicio = null;
let formDataEnvio = null; // se guarda para poder reintentar el envío sin re-grabar
let nombreEncuestado = "";
let dniEncuestado = "";

document.addEventListener("DOMContentLoaded", async () => {
  if (!asignacionId || !encuestaId) {
    document.getElementById("datosTitulo").textContent = "Enlace inválido";
    document.getElementById("datosDescripcion").textContent = "Vuelve a la lista de encuestas e inténtalo de nuevo.";
    return;
  }

  try {
    encuesta = await EncuestasAPI.detalle(encuestaId);
    document.getElementById("datosTitulo").textContent = encuesta.Titulo;
    document.getElementById("datosDescripcion").textContent = encuesta.Descripcion || "";
    document.getElementById("gateTitulo").textContent = encuesta.Titulo;
    document.getElementById("gateDescripcion").textContent = "Confirma los permisos para esta entrevista.";

    preguntas = (encuesta.preguntas || [])
      .slice()
      .sort((a, b) => a.Orden - b.Orden)
      .map((p) => {
        let config = {};
        try {
          config = p.ConfiguracionJSON ? JSON.parse(p.ConfiguracionJSON) : {};
        } catch {
          config = {};
        }
        return { ...p, config, opciones: p.opciones || [], saltos: p.saltos || [] };
      });

    // si la encuesta no exige audio/geo, no bloqueamos por esos ítems
    if (!encuesta.RequiereGeolocacion) {
      geoOk = true;
      document.getElementById("gateGeo").style.display = "none";
    }
    if (!encuesta.RequiereAudio) {
      audioOk = true;
      document.getElementById("gateAudio").style.display = "none";
    }
  } catch (err) {
    document.getElementById("datosTitulo").textContent = "No se pudo cargar la encuesta";
    document.getElementById("datosDescripcion").textContent = err.message;
    return;
  }

  document.getElementById("btnContinuarDatos").addEventListener("click", continuarDesdeDatos);
  document.getElementById("btnSolicitarPermisos").addEventListener("click", solicitarPermisos);
  document.getElementById("btnAnterior").addEventListener("click", irAnterior);
  document.getElementById("btnSiguiente").addEventListener("click", irSiguienteOFinalizar);
  document.getElementById("btnOtraPersona").addEventListener("click", encuestarOtraPersona);
  document.getElementById("btnTerminarCampania").addEventListener("click", terminarCampania);
  document.getElementById("btnSalir").addEventListener("click", salir);
});

function continuarDesdeDatos() {
  const nombre = document.getElementById("inputNombreEncuestado").value.trim();
  const dni = document.getElementById("inputDniEncuestado").value.trim();
  const errorEl = document.getElementById("datosError");
  errorEl.classList.remove("show");

  if (!nombre || !dni) {
    errorEl.textContent = "Ingresa el nombre y el DNI de la persona a encuestar.";
    errorEl.classList.add("show");
    return;
  }

  nombreEncuestado = nombre;
  dniEncuestado = dni;

  document.getElementById("datosScreen").hidden = true;
  document.getElementById("gateScreen").hidden = false;
}

function salir() {
  if (indiceActual > 0 || historialVisitado.length > 0) {
    if (!confirm("¿Salir sin terminar? Perderás el progreso de esta encuesta.")) return;
  }
  detenerCapturaEnSegundoPlano();
  window.location.href = "index.html";
}

/* ---------------------------------------------------------------
   HARD CONSTRAINTS: geolocalización + micrófono
--------------------------------------------------------------- */
async function solicitarPermisos() {
  const btn = document.getElementById("btnSolicitarPermisos");
  const errorEl = document.getElementById("gateError");
  errorEl.classList.remove("show");
  btn.disabled = true;
  btn.textContent = "Solicitando permisos...";

  if (encuesta.RequiereGeolocacion && !geoOk) {
    try {
      await solicitarGeolocalizacion();
      geoOk = true;
      document.getElementById("gateGeoEstado").textContent = "Concedido ✅";
      document.getElementById("gateGeo").classList.add("gate-item-ok");
    } catch (err) {
      document.getElementById("gateGeoEstado").textContent = "Rechazado ❌";
      document.getElementById("gateGeo").classList.add("gate-item-error");
    }
  }

  if (encuesta.RequiereAudio && !audioOk) {
    try {
      await solicitarMicrofono();
      audioOk = true;
      document.getElementById("gateAudioEstado").textContent = "Concedido ✅";
      document.getElementById("gateAudio").classList.add("gate-item-ok");
    } catch (err) {
      document.getElementById("gateAudioEstado").textContent = "Rechazado ❌";
      document.getElementById("gateAudio").classList.add("gate-item-error");
    }
  }

  btn.disabled = false;
  btn.textContent = "Dar permisos y comenzar";

  if (!geoOk || !audioOk) {
    errorEl.textContent =
      "Esta encuesta requiere ambos permisos para continuar. Actívalos desde la configuración de tu navegador y vuelve a intentar.";
    errorEl.classList.add("show");
    return;
  }

  // ambos concedidos (o no requeridos): arrancamos
  fechaHoraInicio = new Date().toISOString();
  try {
    await AsignacionesAPI.iniciar(asignacionId);
  } catch {
    /* no bloqueante: si ya estaba "EnCurso" o falla, seguimos igual */
  }

  document.getElementById("gateScreen").hidden = true;
  document.getElementById("wizardScreen").hidden = false;
  renderPreguntaActual();
}

function solicitarGeolocalizacion() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Geolocalización no soportada"));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        ultimaLat = pos.coords.latitude;
        ultimaLng = pos.coords.longitude;
        resolverUbicacionTexto(ultimaLat, ultimaLng);
        // captura continua en segundo plano mientras dura el llenado
        geoWatchId = navigator.geolocation.watchPosition(
          (p) => {
            ultimaLat = p.coords.latitude;
            ultimaLng = p.coords.longitude;
          },
          () => {},
          { enableHighAccuracy: true }
        );
        resolve();
      },
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

/**
 * Convierte lat/lng en Departamento/Provincia/Distrito usando
 * OpenStreetMap Nominatim (gratis, sin API key). Es "best effort":
 * si falla o no hay internet para geocodificar, la encuesta igual
 * se envía con las coordenadas crudas guardadas.
 */
async function resolverUbicacionTexto(lat, lng) {
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1&accept-language=es`,
      { headers: { "Accept-Language": "es" } }
    );
    const data = await resp.json();
    const addr = data.address || {};
    ultimoDepartamento = addr.state || addr.region || null;
    ultimaProvincia = addr.county || addr.state_district || null;
    ultimoDistrito = addr.city || addr.town || addr.village || addr.suburb || addr.municipality || null;
  } catch {
    // sin internet o falló el servicio de geocodificación — no bloquea el flujo
  }
}

async function solicitarMicrofono() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  // Bitrate fijo y bajo (32kbps) — de sobra para voz clara, pero reduce
  // el archivo ~4x frente al valor por defecto del navegador. Crítico en
  // campo con subida móvil típica de ~3 Mbps (dato OSIPTEL, abril 2026).
  const opciones = MediaRecorder.isTypeSupported("audio/webm")
    ? { mimeType: "audio/webm", audioBitsPerSecond: 32000 }
    : { audioBitsPerSecond: 32000 };
  mediaRecorder = new MediaRecorder(stream, opciones);
  audioChunks = [];
  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) audioChunks.push(e.data);
  };
  mediaRecorder.start();
}

function detenerCapturaEnSegundoPlano() {
  if (geoWatchId !== null) navigator.geolocation.clearWatch(geoWatchId);
  if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
}

/* ---------------------------------------------------------------
   RENDER DE PREGUNTAS
--------------------------------------------------------------- */
function renderPreguntaActual() {
  const pregunta = preguntas[indiceActual];
  document.getElementById("progressLabel").textContent = `Pregunta ${indiceActual + 1} de ${preguntas.length}`;
  document.getElementById("progressFill").style.width = `${((indiceActual + 1) / preguntas.length) * 100}%`;
  document.getElementById("btnAnterior").disabled = historialVisitado.length === 0;
  document.getElementById("btnSiguiente").textContent = indiceActual === preguntas.length - 1 ? "Finalizar" : "Siguiente →";

  const guardada = respuestasMap[pregunta.PreguntaId] || {};
  document.getElementById("preguntaCard").innerHTML = `
    <h3 style="margin-bottom:16px;">${escapeHtml(pregunta.TituloPregunta)}${pregunta.Obligatoria ? ' <span style="color:var(--danger)">*</span>' : ""}</h3>
    ${cuerpoPregunta(pregunta, guardada)}
    ${pregunta.RequiereEvidencia ? bloqueEvidencia(pregunta) : ""}
  `;

  bindInputsPregunta(pregunta);
}

function bloqueEvidencia(p) {
  const yaAdjunta = evidenciaParaSubir[p.PreguntaId];
  return `
    <div style="margin-top:14px;padding-top:14px;border-top:1px dashed var(--border-color);">
      <label class="field-hint" style="display:block;margin-bottom:6px;font-weight:600;">
        📎 Evidencia fotográfica requerida <span style="color:var(--danger)">*</span>
      </label>
      <input type="file" id="evidenciaInput" accept="image/*" style="width:100%;padding:10px;border:1.5px dashed var(--border-color);border-radius:8px;background:var(--bg-app);">
      <div class="field-hint">Máximo 60MB.${yaAdjunta ? ` Archivo actual: ${yaAdjunta.name}` : ""}</div>
      <div class="auth-error" id="evidenciaError"></div>
    </div>
  `;
}

function cuerpoPregunta(p, guardada) {
  const opciones = p.Aleatorizar ? mezclar(p.opciones.slice()) : p.opciones;

  switch (p.Tipo) {
    case "corta":
      return `<input type="text" id="respuestaInput" maxlength="${p.config.maxChars || 200}" value="${escapeHtml(guardada.valorTexto || "")}" placeholder="Tu respuesta" style="width:100%;padding:12px;border:1.5px solid var(--border-color);border-radius:8px;font-size:0.95rem;">`;

    case "parrafo":
      return `<textarea id="respuestaInput" rows="4" maxlength="${p.config.maxChars || 1000}" placeholder="Tu respuesta" style="width:100%;padding:12px;border:1.5px solid var(--border-color);border-radius:8px;font-size:0.95rem;font-family:inherit;resize:vertical;">${escapeHtml(guardada.valorTexto || "")}</textarea>`;

    case "opcion_multiple":
      return `<div class="opciones-respuesta">${opciones
        .map(
          (o) => `
        <label class="opcion-respuesta-row">
          <input type="radio" name="respuestaRadio" value="${o.OpcionId}" ${guardada.opcionId === o.OpcionId ? "checked" : ""}>
          <span>${escapeHtml(o.Texto)}</span>
        </label>`
        )
        .join("")}</div>`;

    case "casillas":
      return `<div class="opciones-respuesta">${opciones
        .map(
          (o) => `
        <label class="opcion-respuesta-row">
          <input type="checkbox" name="respuestaCheckbox" value="${o.OpcionId}" ${(guardada.opcionesIds || []).includes(o.OpcionId) ? "checked" : ""}>
          <span>${escapeHtml(o.Texto)}</span>
        </label>`
        )
        .join("")}</div>`;

    case "lista":
      return `<select id="respuestaInput" style="width:100%;padding:12px;border:1.5px solid var(--border-color);border-radius:8px;font-size:0.95rem;">
        <option value="">Selecciona una opción…</option>
        ${opciones.map((o) => `<option value="${o.OpcionId}" ${guardada.opcionId === o.OpcionId ? "selected" : ""}>${escapeHtml(o.Texto)}</option>`).join("")}
      </select>`;

    case "calificacion": {
      const max = p.config.ratingMax || 5;
      if (p.config.ratingStyle === "numero") {
        return `<div class="rating-numeros">${Array.from({ length: max }, (_, i) => i + 1)
          .map((n) => `<button type="button" class="rating-num-btn ${guardada.valorNumero === n ? "activo" : ""}" data-rating="${n}">${n}</button>`)
          .join("")}</div>`;
      }
      return `<div class="rating-estrellas">${Array.from({ length: max }, (_, i) => i + 1)
        .map((n) => `<span class="estrella ${guardada.valorNumero >= n ? "activa" : ""}" data-rating="${n}">★</span>`)
        .join("")}</div>`;
    }

    case "fecha":
      return `<input type="date" id="respuestaInput" value="${guardada.valorFecha || ""}" style="padding:12px;border:1.5px solid var(--border-color);border-radius:8px;font-size:0.95rem;">`;

    case "archivo": {
      const extensiones = (p.config.allowedExtensions || "pdf,jpg,png")
        .split(",")
        .map((e) => `.${e.trim().replace(/^\./, "")}`)
        .join(",");
      const maxMB = p.config.maxFileSizeMB || 10;
      return `
        <input type="file" id="respuestaInput" accept="${extensiones}" multiple style="width:100%;padding:10px;border:1.5px dashed var(--border-color);border-radius:8px;background:var(--bg-app);">
        <div class="field-hint">Formatos permitidos: ${p.config.allowedExtensions || "pdf,jpg,png"} — máximo ${maxMB}MB c/u — puedes elegir varios</div>
        <div class="auth-error" id="archivoError"></div>`;
    }

    default:
      return "";
  }
}

function mezclar(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Comprime imágenes en el propio celular ANTES de subirlas (reduce
 * ~10-20MB de una foto de cámara a unos cientos de KB). Crítico en
 * campo: con ~3 Mbps de subida promedio (OSIPTEL abril 2026), una
 * foto sin comprimir puede tardar más de un minuto en subir.
 * PDFs y otros archivos no-imagen se dejan intactos.
 */
async function comprimirImagenSiAplica(file) {
  if (!file.type.startsWith("image/")) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const MAX_DIM = 1600;
    let { width, height } = bitmap;
    if (width > MAX_DIM || height > MAX_DIM) {
      const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.75));
    if (!blob) return file; // si el navegador no puede, seguimos con el original — nunca bloqueamos

    const nombreComprimido = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], nombreComprimido, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function bindInputsPregunta(p) {
  const guardarTexto = () => {
    const el = document.getElementById("respuestaInput");
    if (el) actualizarRespuesta(p, { valorTexto: el.value });
  };

  if (p.RequiereEvidencia) {
    const evidenciaInput = document.getElementById("evidenciaInput");
    if (evidenciaInput) {
      evidenciaInput.addEventListener("change", async (e) => {
        let archivo = e.target.files[0];
        const errorEl = document.getElementById("evidenciaError");
        errorEl.classList.remove("show");

        if (!archivo) {
          delete evidenciaParaSubir[p.PreguntaId];
          return;
        }

        archivo = await comprimirImagenSiAplica(archivo);

        const MAX_EVIDENCIA_BYTES = 60 * 1024 * 1024;
        if (archivo.size > MAX_EVIDENCIA_BYTES) {
          errorEl.textContent = "La foto pesa más de 60MB. Elige una más liviana.";
          errorEl.classList.add("show");
          e.target.value = "";
          delete evidenciaParaSubir[p.PreguntaId];
          return;
        }
        evidenciaParaSubir[p.PreguntaId] = archivo;
      });
    }
  }

  if (["corta", "parrafo"].includes(p.Tipo)) {
    document.getElementById("respuestaInput").addEventListener("input", guardarTexto);
  }

  if (p.Tipo === "lista") {
    document.getElementById("respuestaInput").addEventListener("change", (e) => {
      actualizarRespuesta(p, { opcionId: e.target.value ? Number(e.target.value) : null });
    });
  }

  if (p.Tipo === "fecha") {
    document.getElementById("respuestaInput").addEventListener("change", (e) => {
      actualizarRespuesta(p, { valorFecha: e.target.value });
    });
  }

  if (p.Tipo === "archivo") {
    document.getElementById("respuestaInput").addEventListener("change", async (e) => {
      let archivos = Array.from(e.target.files || []);
      const errorEl = document.getElementById("archivoError");
      errorEl.classList.remove("show");

      if (archivos.length === 0) {
        actualizarRespuesta(p, { valorTexto: "" });
        delete archivosParaSubir[p.PreguntaId];
        return;
      }

      const extPermitidas = (p.config.allowedExtensions || "pdf,jpg,png").split(",").map((x) => x.trim().toLowerCase());
      const maxBytes = (p.config.maxFileSizeMB || 10) * 1024 * 1024;

      // 1) validar extensión del archivo ORIGINAL, antes de comprimir
      for (const archivo of archivos) {
        const extArchivo = archivo.name.split(".").pop().toLowerCase();
        if (!extPermitidas.includes(extArchivo)) {
          errorEl.textContent = `"${archivo.name}" no tiene un formato permitido. Usa: ${extPermitidas.join(", ")}`;
          errorEl.classList.add("show");
          e.target.value = "";
          actualizarRespuesta(p, { valorTexto: "" });
          delete archivosParaSubir[p.PreguntaId];
          return;
        }
      }

      // 2) comprimir imágenes — reduce tiempo de subida en campo (PDFs quedan igual)
      archivos = await Promise.all(archivos.map((a) => comprimirImagenSiAplica(a)));

      // 3) validar el tamaño YA comprimido
      for (const archivo of archivos) {
        if (archivo.size > maxBytes) {
          errorEl.textContent = `"${archivo.name}" pesa más de ${p.config.maxFileSizeMB || 10}MB.`;
          errorEl.classList.add("show");
          e.target.value = "";
          actualizarRespuesta(p, { valorTexto: "" });
          delete archivosParaSubir[p.PreguntaId];
          return;
        }
      }

      actualizarRespuesta(p, { valorTexto: archivos.map((a) => a.name).join(", ") });
      archivosParaSubir[p.PreguntaId] = archivos;
    });
  }

  if (p.Tipo === "opcion_multiple") {
    document.querySelectorAll('input[name="respuestaRadio"]').forEach((r) => {
      r.addEventListener("change", (e) => actualizarRespuesta(p, { opcionId: Number(e.target.value) }));
    });
  }

  if (p.Tipo === "casillas") {
    document.querySelectorAll('input[name="respuestaCheckbox"]').forEach((c) => {
      c.addEventListener("change", () => {
        const seleccionadas = Array.from(document.querySelectorAll('input[name="respuestaCheckbox"]:checked')).map((x) => Number(x.value));
        actualizarRespuesta(p, { opcionesIds: seleccionadas });
      });
    });
  }

  if (p.Tipo === "calificacion") {
    const selector = p.config.ratingStyle === "numero" ? ".rating-num-btn" : ".estrella";
    document.querySelectorAll(selector).forEach((el) => {
      el.addEventListener("click", () => {
        actualizarRespuesta(p, { valorNumero: Number(el.dataset.rating) });
        renderPreguntaActual(); // re-pinta para reflejar la selección visualmente
      });
    });
  }
}

function actualizarRespuesta(pregunta, campos) {
  respuestasMap[pregunta.PreguntaId] = {
    preguntaId: pregunta.PreguntaId,
    ...respuestasMap[pregunta.PreguntaId],
    ...campos,
  };
}

/* ---------------------------------------------------------------
   NAVEGACIÓN (con saltos condicionales)
--------------------------------------------------------------- */
function respuestaEsValida(pregunta) {
  if (pregunta.RequiereEvidencia && !evidenciaParaSubir[pregunta.PreguntaId]) {
    return false;
  }
  if (!pregunta.Obligatoria) return true;
  const r = respuestasMap[pregunta.PreguntaId];
  if (!r) return false;
  switch (pregunta.Tipo) {
    case "casillas":
      return !!(r.opcionesIds && r.opcionesIds.length > 0);
    case "opcion_multiple":
    case "lista":
      return r.opcionId != null;
    case "calificacion":
      return r.valorNumero != null;
    case "fecha":
      return !!r.valorFecha;
    case "archivo":
      return !!r.valorTexto;
    default:
      return !!(r.valorTexto && r.valorTexto.trim());
  }
}

function irAnterior() {
  if (historialVisitado.length === 0) return;
  indiceActual = historialVisitado.pop();
  renderPreguntaActual();
}

function irSiguienteOFinalizar() {
  const pregunta = preguntas[indiceActual];

  if (!respuestaEsValida(pregunta)) {
    showToast(
      pregunta.RequiereEvidencia && !evidenciaParaSubir[pregunta.PreguntaId]
        ? "Esta pregunta requiere que subas una foto de evidencia."
        : "Esta pregunta es obligatoria."
    );
    return;
  }

  const respuestaGuardada = respuestasMap[pregunta.PreguntaId] || {};
  const salto = (pregunta.saltos || []).find((s) => s.OpcionDisparadoraId === respuestaGuardada.opcionId);

  if (salto && salto.AccionEspecial === "FinalizarEncuesta") {
    finalizarEncuesta();
    return;
  }

  historialVisitado.push(indiceActual);

  if (salto && salto.PreguntaDestinoId) {
    const destinoIndex = preguntas.findIndex((p) => p.PreguntaId === salto.PreguntaDestinoId);
    if (destinoIndex !== -1) {
      indiceActual = destinoIndex;
      renderPreguntaActual();
      return;
    }
  }

  if (indiceActual < preguntas.length - 1) {
    indiceActual++;
    renderPreguntaActual();
  } else {
    finalizarEncuesta();
  }
}

/* ---------------------------------------------------------------
   ENVÍO FINAL
--------------------------------------------------------------- */
async function finalizarEncuesta() {
  document.getElementById("wizardScreen").hidden = true;
  document.getElementById("enviandoScreen").hidden = false;

  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    try {
      audioBlobFinal = await Promise.race([
        new Promise((resolve) => {
          mediaRecorder.addEventListener("stop", () => resolve(new Blob(audioChunks, { type: "audio/webm" })), { once: true });
          mediaRecorder.stop();
        }),
        new Promise((resolve) => {
          // salvavidas: si el evento "stop" nunca llega, no nos quedamos
          // colgados en "Enviando..." para siempre.
          setTimeout(() => resolve(new Blob(audioChunks, { type: "audio/webm" })), 5000);
        }),
      ]);
    } catch {
      audioBlobFinal = audioChunks.length ? new Blob(audioChunks, { type: "audio/webm" }) : null;
    }
  }
  if (geoWatchId !== null) navigator.geolocation.clearWatch(geoWatchId);
  if (encuesta.RequiereGeolocacion && ultimaLat != null) {
    await resolverUbicacionTexto(ultimaLat, ultimaLng);
  }

  const archivoPreguntaIds = [];
  formDataEnvio = new FormData();

  Object.keys(archivosParaSubir).forEach((preguntaId) => {
    archivosParaSubir[preguntaId].forEach((archivo) => {
      formDataEnvio.append("archivos", archivo, archivo.name);
      archivoPreguntaIds.push(preguntaId);
    });
  });

  Object.keys(evidenciaParaSubir).forEach((preguntaId) => {
    formDataEnvio.append("archivos", evidenciaParaSubir[preguntaId], evidenciaParaSubir[preguntaId].name);
    archivoPreguntaIds.push(preguntaId);
  });

  const payload = {
    encuestaId,
    asignacionId,
    nombreEncuestado,
    dniEncuestado,
    fechaHoraInicio,
    lat: ultimaLat,
    lng: ultimaLng,
    departamento: ultimoDepartamento,
    provincia: ultimaProvincia,
    distrito: ultimoDistrito,
    respuestas: Object.values(respuestasMap),
    archivoPreguntaIds,
  };

  formDataEnvio.append("payload", JSON.stringify(payload));
  if (audioBlobFinal) {
    formDataEnvio.append("audio", audioBlobFinal, "grabacion.webm");
  }

  await enviar();
}

async function enviar() {
  try {
    await RespuestasAPI.registrar(formDataEnvio);
    detenerAudioSolamente();
    document.getElementById("enviandoScreen").hidden = true;
    document.getElementById("exitoNombrePersona").textContent = nombreEncuestado;
    document.getElementById("exitoScreen").hidden = false;
  } catch (err) {
    document.getElementById("enviandoScreen").hidden = true;
    document.getElementById("wizardScreen").hidden = false;
    showToast(`No se pudo enviar: ${err.message}. Intenta de nuevo.`);
  }
}

/* No se detiene el GPS aquí: sigue activo para la siguiente persona.
   Solo se libera el grabador de audio, que sí debe ser uno nuevo por persona. */
function detenerAudioSolamente() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
}

/* ---------------------------------------------------------------
   ESQUEMA 1 A MUCHOS: la misma asignación sirve para varias personas
--------------------------------------------------------------- */
function encuestarOtraPersona() {
  respuestasMap = {};
  archivosParaSubir = {};
  evidenciaParaSubir = {};
  indiceActual = 0;
  historialVisitado = [];
  nombreEncuestado = "";
  dniEncuestado = "";
  audioBlobFinal = null;
  audioChunks = [];
  mediaRecorder = null;

  if (encuesta.RequiereAudio) {
    audioOk = false;
    document.getElementById("gateAudioEstado").textContent = "Pendiente";
    document.getElementById("gateAudio").classList.remove("gate-item-ok", "gate-item-error");
  }

  document.getElementById("inputNombreEncuestado").value = "";
  document.getElementById("inputDniEncuestado").value = "";
  document.getElementById("datosError").classList.remove("show");
  document.getElementById("exitoScreen").hidden = true;
  document.getElementById("datosScreen").hidden = false;
}

async function terminarCampania() {
  try {
    await AsignacionesAPI.finalizar(asignacionId);
  } catch (err) {
    showToast(err.message);
  }
  detenerCapturaEnSegundoPlano();
  window.location.href = "index.html";
}
