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
  window.location.href = "index.html";
}

/* ---------- fetch central con manejo de errores/token ---------- */
async function apiFetch(path, { method = "GET", body, isFormData = false } = {}) {
  const headers = {};
  const token = obtenerToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (!isFormData) headers["Content-Type"] = "application/json";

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
  solicitarRecuperacion: (correo) => apiFetch("/auth/recuperar", { method: "POST", body: { correo } }),
  restablecerPassword: (correo, codigo, nuevaContrasena) =>
    apiFetch("/auth/restablecer", { method: "POST", body: { correo, codigo, nuevaContrasena } }),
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

/* ---------- Dashboard ---------- */
const DashboardAPI = {
  resumen: () => apiFetch("/dashboard/resumen"),
  avanceCampanias: () => apiFetch("/dashboard/avance-campanias"),
};

/* ---------- Evidencias (repositorio de auditoría / "encuestados") ---------- */
const EvidenciasAPI = {
  listar: (encuestaId) => apiFetch(`/evidencias${encuestaId ? `?encuestaId=${encuestaId}` : ""}`),
  detalle: (respuestaId) => apiFetch(`/evidencias/${respuestaId}`),
};
