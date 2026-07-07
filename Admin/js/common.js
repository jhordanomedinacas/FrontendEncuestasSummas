/* ============================================================
   common.js — utilidades compartidas por TODAS las páginas
   (dashboard, usuarios, encuestas, encuestados, configuración)
============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  bindModalClosers();
  bindConfirmDelete();
});

/* ---------- toast ---------- */
function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove("show"), 2400);
}

/* ---------- modales ---------- */
function openModal(id) { document.getElementById(id)?.classList.add("active"); }
function closeModal(id) { document.getElementById(id)?.classList.remove("active"); }

function bindModalClosers() {
  document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll(".modal-overlay").forEach(ov => {
    ov.addEventListener("click", (e) => { if (e.target === ov) ov.classList.remove("active"); });
  });
}

/* ---------- confirmación de borrado (reutilizable en cualquier página) ---------- */
let pendingDelete = null;

function askDelete(message, onConfirm) {
  const msgEl = document.getElementById("confirmMessage");
  if (msgEl) msgEl.textContent = message;
  pendingDelete = onConfirm;
  openModal("confirmModal");
}

function bindConfirmDelete() {
  const btn = document.getElementById("btnConfirmDelete");
  if (!btn) return;
  btn.addEventListener("click", () => {
    if (typeof pendingDelete === "function") pendingDelete();
    closeModal("confirmModal");
  });
}

/* ---------- utilidades de texto ---------- */
function escapeHtml(str) {
  return (str || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function initials(name) {
  return name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
}

/* ---------- menú lateral en móvil ---------- */
document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("mobileMenuToggle");
  const sidebar = document.querySelector(".sidebar");
  const overlay = document.getElementById("sidebarOverlay");

  function abrirMenu() {
    sidebar.classList.add("open");
    if (overlay) overlay.classList.add("show");
    document.body.style.overflow = "hidden";
  }
  function cerrarMenu() {
    sidebar.classList.remove("open");
    if (overlay) overlay.classList.remove("show");
    document.body.style.overflow = "";
  }

  if (toggle && sidebar) {
    toggle.addEventListener("click", () => {
      sidebar.classList.contains("open") ? cerrarMenu() : abrirMenu();
    });
  }
  if (overlay) overlay.addEventListener("click", cerrarMenu);

  // al tocar cualquier link del menú en móvil, ciérralo (mejor UX)
  document.querySelectorAll(".nav-item").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.innerWidth <= 860) cerrarMenu();
    });
  });
});

/* ---------- iconos SVG inline ---------- */
function iconEdit() { return `<svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>`; }
function iconTrash() { return `<svg viewBox="0 0 24 24"><path d="M6 7h12l-1 13H7L6 7zm3-4h6l1 2h4v2H2V5h4l1-2z"/></svg>`; }
function iconDup() { return `<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 00-2 2v14h2V3h12V1zm3 4H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2zm0 16H8V7h11v14z"/></svg>`; }
function iconEye() { return `<svg viewBox="0 0 24 24"><path d="M12 5c-7 0-10 7-10 7s3 7 10 7 10-7 10-7-3-7-10-7zm0 12a5 5 0 110-10 5 5 0 010 10zm0-8a3 3 0 100 6 3 3 0 000-6z"/></svg>`; }
function iconPlay() { return `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`; }
function iconMic() { return `<svg viewBox="0 0 24 24" style="width:16px;height:16px;vertical-align:-3px;"><path d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-2.08A7 7 0 0019 11h-2z"/></svg>`; }
function iconPaperclip() { return `<svg viewBox="0 0 24 24" style="width:16px;height:16px;vertical-align:-3px;"><path d="M16.5 6v11.5a4 4 0 01-8 0V5a2.5 2.5 0 015 0v10.5a1 1 0 01-2 0V6H10v9.5a2.5 2.5 0 005 0V5a4 4 0 00-8 0v12.5a5.5 5.5 0 0011 0V6h-1.5z"/></svg>`; }
