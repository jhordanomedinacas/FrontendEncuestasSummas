/* ============================================================
   usuarios.js — CRUD real + asignación de encuestas al Encuestador
============================================================ */

let usuariosCache = [];
let encuestasActivasCache = [];       // para pintar el checklist
let asignacionesOriginales = new Map(); // EncuestaId -> {AsignacionId, Estado} del usuario que se está editando

document.addEventListener("DOMContentLoaded", () => {
  cargarUsuarios();
  document.getElementById("btnNewUser").addEventListener("click", () => openUserModal());
  document.getElementById("btnSaveUser").addEventListener("click", saveUser);
  document.getElementById("userSearch").addEventListener("input", renderUsers);
  document.getElementById("userRole").addEventListener("change", actualizarVisibilidadEncuestas);
});

async function cargarUsuarios() {
  try {
    usuariosCache = await UsuariosAPI.listar();
    renderUsers();
  } catch (err) {
    showToast(err.message);
  }
}

function renderUsers() {
  const q = (document.getElementById("userSearch").value || "").toLowerCase();
  const body = document.getElementById("usersTableBody");
  const filtered = usuariosCache.filter(
    (u) => u.NombreCompleto.toLowerCase().includes(q) || u.Correo.toLowerCase().includes(q)
  );

  document.getElementById("usersEmpty").hidden = filtered.length !== 0;

  body.innerHTML = filtered
    .map(
      (u) => `
    <tr>
      <td>
        <div class="cell-user">
          <div class="avatar-sm">${initials(u.NombreCompleto)}</div>
          <div><strong>${u.NombreCompleto}</strong><span>${u.Rol}</span></div>
        </div>
      </td>
      <td>${u.Correo}</td>
      <td>${u.Rol}</td>
      <td><span class="badge ${u.Estado === "Activo" ? "ok" : "off"}">${u.Estado}</span></td>
      <td>${u.UltimoAcceso ? new Date(u.UltimoAcceso).toLocaleString("es-PE") : "Nunca"}</td>
      <td>
        <div class="row-actions">
          <button data-edit="${u.UsuarioId}" title="Editar">${iconEdit()}</button>
          <button data-del="${u.UsuarioId}" class="danger" title="Eliminar">${iconTrash()}</button>
        </div>
      </td>
    </tr>
  `
    )
    .join("");

  body.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openUserModal(b.dataset.edit)));
  body.querySelectorAll("[data-del]").forEach((b) =>
    b.addEventListener("click", () => {
      const u = usuariosCache.find((x) => String(x.UsuarioId) === b.dataset.del);
      askDelete(`¿Eliminar por completo al usuario "${u.NombreCompleto}"? Esta acción no se puede deshacer.`, async () => {
        try {
          await UsuariosAPI.eliminar(u.UsuarioId);
          showToast("Usuario eliminado");
          cargarUsuarios();
        } catch (err) {
          showToast(err.message);
        }
      });
    })
  );
}

function actualizarVisibilidadEncuestas() {
  const rol = document.getElementById("userRole").value;
  document.getElementById("userEncuestasGroup").hidden = rol !== "Encuestador";
  document.getElementById("userVistasGroup").hidden = rol !== "Supervisor";
}

async function openUserModal(id) {
  const isEdit = !!id;
  const u = isEdit ? usuariosCache.find((x) => String(x.UsuarioId) === String(id)) : null;

  document.getElementById("userModalTitle").textContent = isEdit ? "Editar usuario" : "Nuevo usuario";
  document.getElementById("userId").value = isEdit ? u.UsuarioId : "";
  document.getElementById("userName").value = isEdit ? u.NombreCompleto : "";
  document.getElementById("userEmail").value = isEdit ? u.Correo : "";
  document.getElementById("userEmail").disabled = isEdit;
  document.getElementById("userRole").value = isEdit ? u.Rol : "Encuestador";
  document.getElementById("userStatus").value = isEdit ? u.Estado : "Activo";
  document.getElementById("userPassword").value = "";
  document.getElementById("userPassword").placeholder = isEdit
    ? "(no se puede cambiar desde aquí todavía)"
    : "Contraseña temporal";
  document.getElementById("userPassword").disabled = isEdit;

  actualizarVisibilidadEncuestas();
  openModal("userModal");

  // pre-marcar las vistas ya asignadas, si es un Supervisor existente
  const vistasActuales = isEdit && u.VistasPermitidas ? u.VistasPermitidas.split(",") : [];
  document.querySelectorAll("#userVistasGroup input[data-vista]").forEach((cb) => {
    cb.checked = vistasActuales.includes(cb.dataset.vista);
  });

  await cargarChecklistEncuestas(isEdit ? u.UsuarioId : null);
}

async function cargarChecklistEncuestas(usuarioId) {
  const contenedor = document.getElementById("userEncuestasLista");
  contenedor.innerHTML = `<p class="muted-text" style="font-size:0.8rem;">Cargando encuestas…</p>`;
  asignacionesOriginales = new Map();

  try {
    if (encuestasActivasCache.length === 0) {
      const todas = await EncuestasAPI.listar();
      encuestasActivasCache = todas.filter((e) => e.Estado === "Activa");
    }

    if (usuarioId) {
      const asignaciones = await AsignacionesAPI.porUsuario(usuarioId);
      asignaciones.forEach((a) => asignacionesOriginales.set(a.EncuestaId, a));
    }

    if (encuestasActivasCache.length === 0) {
      contenedor.innerHTML = `<p class="muted-text" style="font-size:0.8rem;">No hay encuestas activas todavía. Publica una desde "Encuestas & preguntas".</p>`;
      return;
    }

    contenedor.innerHTML = encuestasActivasCache
      .map((e) => {
        const asignacion = asignacionesOriginales.get(e.EncuestaId);
        const marcada = !!asignacion;
        const bloqueada = asignacion && asignacion.Estado !== "Pendiente";
        return `
        <label class="checklist-item" title="${bloqueada ? "Ya en curso o finalizada — no se puede quitar" : ""}">
          <input type="checkbox" data-encuesta-id="${e.EncuestaId}" ${marcada ? "checked" : ""} ${bloqueada ? "disabled" : ""}>
          <span>${e.Titulo}</span>
          <span class="checklist-item-id">${e.EncuestaId}</span>
        </label>`;
      })
      .join("");
  } catch (err) {
    contenedor.innerHTML = `<p class="muted-text" style="font-size:0.8rem;color:var(--danger)">${err.message}</p>`;
  }
}

async function saveUser() {
  const id = document.getElementById("userId").value;
  const nombreCompleto = document.getElementById("userName").value.trim();
  const correo = document.getElementById("userEmail").value.trim();
  const rol = document.getElementById("userRole").value;
  const estado = document.getElementById("userStatus").value;
  const passwordTemporal = document.getElementById("userPassword").value;

  if (!nombreCompleto || !correo) {
    showToast("Completa nombre y correo");
    return;
  }

  const vistasPermitidas = Array.from(document.querySelectorAll("#userVistasGroup input[data-vista]:checked")).map(
    (cb) => cb.dataset.vista
  );

  try {
    let usuarioId = id;

    if (id) {
      await UsuariosAPI.actualizar(id, { nombreCompleto, rol, estado, vistasPermitidas });
    } else {
      if (!passwordTemporal) {
        showToast("Ingresa una contraseña temporal");
        return;
      }
      const creado = await UsuariosAPI.crear({ nombreCompleto, correo, rol, passwordTemporal, vistasPermitidas });
      usuarioId = creado.usuarioId;
    }

    if (rol === "Encuestador") {
      await guardarAsignaciones(usuarioId);
    }

    showToast(id ? "Usuario actualizado" : "Usuario creado");
    closeModal("userModal");
    cargarUsuarios();
  } catch (err) {
    showToast(err.message);
  }
}

async function guardarAsignaciones(usuarioId) {
  const checkboxes = document.querySelectorAll("#userEncuestasLista input[data-encuesta-id]");

  for (const cb of checkboxes) {
    const encuestaId = cb.dataset.encuestaId;
    const estabaMarcada = asignacionesOriginales.has(encuestaId);
    const marcadaAhora = cb.checked;

    if (marcadaAhora && !estabaMarcada) {
      try {
        await AsignacionesAPI.asignarMasivo({ encuestaId, asesorIds: [Number(usuarioId)] });
      } catch (err) {
        showToast(`No se pudo asignar ${encuestaId}: ${err.message}`);
      }
    } else if (!marcadaAhora && estabaMarcada && !cb.disabled) {
      const asignacion = asignacionesOriginales.get(encuestaId);
      try {
        await AsignacionesAPI.eliminar(asignacion.AsignacionId);
      } catch (err) {
        showToast(`No se pudo quitar ${encuestaId}: ${err.message}`);
      }
    }
  }
}
