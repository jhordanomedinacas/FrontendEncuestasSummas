/* ============================================================
   constants.js — catálogo de tipos de pregunta del constructor
   (antes vivía en data.js junto al mock; el mock ya no se usa)
============================================================ */
const QUESTION_TYPES = [
  { value: "corta", label: "Respuesta corta" },
  { value: "parrafo", label: "Párrafo" },
  { value: "opcion_multiple", label: "Opción múltiple (selección única)" },
  { value: "casillas", label: "Casillas de verificación (selección múltiple)" },
  { value: "lista", label: "Lista desplegable" },
  { value: "calificacion", label: "Escala de calificación (estrellas o número)" },
  { value: "archivo", label: "Carga de archivos" },
  { value: "fecha", label: "Fecha" },
];
