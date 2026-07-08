/* ============================================================
   api.js — cliente central para hablar con el backend real
   (reemplaza los datos simulados de data.js)
   ============================================================ */

const API_BASE_URL = "https://backendencuestassummas-cxcah9ftfxffgwep.westus2-01.azurewebsites.net/api";

const AUTH_TOKEN_KEY = "panel_auth_token";
const AUTH_USER_KEY = "panel_auth_user";

/* ---------- sesión (JWT) ---------- */
function guardarSesion(token, usuario) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(usuario));
}

function obtenerToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

function obtenerUsuarioActual() {
  const raw = localStorage.getItem(AUTH_USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

function cerrarSesion() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  window.location.href = "../index.html";
}

/* ---------- geolocalización para el registro de actividad ----------
   A diferencia del Encuestador, aquí NUNCA bloquea la acción si se
   niega o no responde — pero SÍ se solicita activamente justo antes
   de cada acción que modifica datos (crear/editar/eliminar), y se
   resuelve a Departamento/Distrito (no coordenadas crudas) para que
   se vea legible en el detalle de "Actividad". */
async function solicitarGeolocalizacionParaAuditoria() {
  const posicion = await new Promise((resolve) => {
    if (!navigator.geolocation) {
      console.warn("[auditoría] Geolocalización no soportada por este navegador.");
      return resolve(null);
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        // negó el permiso o falló — seguimos sin bloquear, pero avisamos en consola
        // (código 1 = PERMISSION_DENIED: revisa el ícono del candado en la barra de
        // direcciones → Ubicación → Permitir, y recarga la página)
        console.warn(`[auditoría] No se pudo obtener geolocalización (código ${err.code}): ${err.message}`);
        resolve(null);
      },
      { timeout: 6000 }
    );
  });

  if (!posicion) return { lat: null, lng: null, departamento: null, distrito: null };

  let departamento = null;
  let distrito = null;
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${posicion.lat}&lon=${posicion.lng}&format=json&addressdetails=1&accept-language=es`,
      { headers: { "Accept-Language": "es" } }
    );
    const data = await resp.json();
    const addr = data.address || {};
    departamento = addr.state || addr.region || null;
    distrito = addr.city || addr.town || addr.village || addr.suburb || addr.municipality || null;
  } catch {
    // sin internet o falló el servicio — igual mandamos las coordenadas crudas
  }

  return { lat: posicion.lat, lng: posicion.lng, departamento, distrito };
}

/* ---------- fetch central con manejo de errores/token ---------- */
async function apiFetch(path, { method = "GET", body, isFormData = false } = {}) {
  const headers = {};
  const token = obtenerToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (!isFormData) headers["Content-Type"] = "application/json";

  if (method !== "GET") {
    const { lat, lng, departamento, distrito } = await solicitarGeolocalizacionParaAuditoria();
    if (lat != null && lng != null) {
      headers["X-Geo-Lat"] = String(lat);
      headers["X-Geo-Lng"] = String(lng);
    }
    if (departamento) headers["X-Geo-Departamento"] = encodeURIComponent(departamento);
    if (distrito) headers["X-Geo-Distrito"] = encodeURIComponent(distrito);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch (err) {
    throw new Error("No se pudo conectar con el servidor. ¿Está corriendo el backend (npm run dev)?");
  }

  // Token inválido o expirado: manda a login
  if (response.status === 401) {
    cerrarSesion();
    throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // respuesta sin body (poco común, pero no debe romper el flujo)
  }

  if (!response.ok) {
    throw new Error((data && data.error) || `Error ${response.status}`);
  }

  return data;
}

/* ---------- Auth ---------- */
const AuthAPI = {
  login: (correo, password) => apiFetch("/auth/login", { method: "POST", body: { correo, password } }),
  verify2FA: (usuarioId, codigo) => apiFetch("/auth/verify-2fa", { method: "POST", body: { usuarioId, codigo } }),
};

/* ---------- Usuarios ---------- */
const UsuariosAPI = {
  listar: () => apiFetch("/usuarios"),
  crear: (payload) => apiFetch("/usuarios", { method: "POST", body: payload }),
  actualizar: (id, payload) => apiFetch(`/usuarios/${id}`, { method: "PUT", body: payload }),
  eliminar: (id) => apiFetch(`/usuarios/${id}`, { method: "DELETE" }),
};

/* ---------- Encuestas ---------- */
const EncuestasAPI = {
  listar: () => apiFetch("/encuestas"),
  detalle: (id) => apiFetch(`/encuestas/${id}`),
  crear: (payload) => apiFetch("/encuestas", { method: "POST", body: payload }),
  guardar: (id, payload) => apiFetch(`/encuestas/${id}`, { method: "PUT", body: payload }),
  publicar: (id) => apiFetch(`/encuestas/${id}/publicar`, { method: "PUT" }),
  eliminar: (id) => apiFetch(`/encuestas/${id}`, { method: "DELETE" }),
};

/* ---------- Campañas ---------- */
const CampaniasAPI = {
  listar: () => apiFetch("/campanias"),
  crear: (payload) => apiFetch("/campanias", { method: "POST", body: payload }),
};

/* ---------- Dashboard ---------- */
const DashboardAPI = {
  resumen: () => apiFetch("/dashboard/resumen"),
  avanceCampanias: () => apiFetch("/dashboard/avance-campanias"),
  respuestasPorDia: (dias = 7, campaniaId = "") =>
    apiFetch(`/dashboard/respuestas-por-dia?dias=${dias}${campaniaId ? `&campaniaId=${campaniaId}` : ""}`),
  campaniasResumen: () => apiFetch("/dashboard/campanias-resumen"),
  rankingEncuestadores: () => apiFetch("/dashboard/ranking-encuestadores"),
};

/* ---------- Asignaciones (encuestas asignadas a un asesor) ---------- */
const AsignacionesAPI = {
  misEncuestas: () => apiFetch("/asignaciones/mis-encuestas"),
  iniciar: (asignacionId) => apiFetch(`/asignaciones/${asignacionId}/iniciar`, { method: "PUT" }),
  finalizar: (asignacionId) => apiFetch(`/asignaciones/${asignacionId}/finalizar`, { method: "PUT" }),
  asignarMasivo: (payload) => apiFetch("/asignaciones/masiva", { method: "POST", body: payload }),
  porUsuario: (usuarioId) => apiFetch(`/asignaciones/usuario/${usuarioId}`),
  porEncuesta: (encuestaId) => apiFetch(`/asignaciones/encuesta/${encuestaId}`),
  listarEncuestadores: () => apiFetch(`/asignaciones/encuestadores`),
  pendientesGlobal: () => apiFetch(`/asignaciones/pendientes`),
  eliminar: (asignacionId) => apiFetch(`/asignaciones/${asignacionId}`, { method: "DELETE" }),
};

/* ---------- Respuestas (envío de una encuesta contestada, con audio) ---------- */
const RespuestasAPI = {
  registrar: (formData) => apiFetch("/respuestas", { method: "POST", body: formData, isFormData: true }),
};

/* ---------- Actividad (auditoría de Admin/Supervisor) ---------- */
const ActividadAPI = {
  listar: () => apiFetch("/actividad"),
};

/* ---------- Evidencias (repositorio de auditoría / "encuestados") ---------- */
const EvidenciasAPI = {
  listar: (encuestaId) => apiFetch(`/evidencias${encuestaId ? `?encuestaId=${encuestaId}` : ""}`),
  detalle: (respuestaId) => apiFetch(`/evidencias/${respuestaId}`),
  eliminar: (respuestaId) => apiFetch(`/evidencias/${respuestaId}`, { method: "DELETE" }),
  actualizarEstadoAuditoria: (respuestaId, estado) =>
    apiFetch(`/evidencias/${respuestaId}/estado-auditoria`, { method: "PUT", body: { estado } }),
  exportarExcel: (encuestaId) =>
    descargarArchivoAutenticado(
      `/evidencias/exportar${encuestaId ? `?encuestaId=${encuestaId}` : ""}`,
      `encuestados_${Date.now()}.xlsx`
    ),
};

/**
 * Descarga un archivo que requiere el token JWT (por eso no se puede
 * usar un <a href> normal — el navegador no manda el Authorization
 * header en una navegación directa). Se trae como blob autenticado y
 * se dispara la descarga con un link temporal.
 */
async function descargarArchivoAutenticado(path, nombreArchivo) {
  const token = obtenerToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    let mensaje = `Error ${response.status}`;
    try {
      const data = await response.json();
      mensaje = data.error || mensaje;
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(mensaje);
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
