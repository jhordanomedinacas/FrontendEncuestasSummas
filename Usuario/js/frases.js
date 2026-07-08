/* ============================================================
   frases.js — mensaje motivacional del día
   Determinístico por fecha (no aleatorio en cada carga): se ve la
   misma frase todo el día, cambia a la medianoche, y no se repite
   hasta haber pasado por las ~90 frases del array (varios meses).

   A propósito NO llama a ninguna API externa para esto — el
   encuestador ya depende de suficiente conectividad para lo
   importante (GPS, audio, fotos); este mensaje no debe sumarle
   ni un solo punto de falla más.
============================================================ */

const FRASES_MOTIVACIONALES = [
  "Hoy es un buen día para sonreír, aunque sea un poquito.",
  "Sigue buscando tus sueños — cada encuesta te acerca más.",
  "Un paso a la vez también es avanzar.",
  "Tu trabajo de hoy construye el mañana que quieres.",
  "Nadie dijo que sería fácil, pero tú ya demostraste que puedes.",
  "El esfuerzo silencioso de hoy es la victoria de mañana.",
  "Cada persona que entrevistas confía un poco en ti — gracias por cuidar eso.",
  "No subestimes lo que logras en un día común.",
  "La constancia le gana al talento cuando el talento no se esfuerza.",
  "Respira. Vas mejor de lo que crees.",
  "Hoy puedes ser la razón por la que alguien sonría.",
  "Las metas grandes se cumplen con días normales bien vividos.",
  "Eres más capaz de lo que el cansancio te dice hoy.",
  "Cada 'sí' y cada 'no' que registras hoy, suma.",
  "El buen trabajo no siempre se aplaude, pero siempre se nota.",
  "Empieza donde estás, con lo que tienes.",
  "Tu actitud de hoy es más importante que tu ánimo de ayer.",
  "No hay pequeños logros, solo logros que aún no valoras.",
  "Sé la energía que te gustaría recibir hoy.",
  "Un día más de esfuerzo es un día menos para la meta.",
  "Hoy no necesitas ser perfecto, solo constante.",
  "La paciencia también es una forma de fortaleza.",
  "Lo que haces hoy, aunque parezca pequeño, importa.",
  "Confía en tu proceso, incluso en los días difíciles.",
  "Cada entrevista bien hecha es un ladrillo más en tu camino.",
  "El buen ánimo también se entrena, como un músculo.",
  "Hoy tienes otra oportunidad de hacerlo un poco mejor que ayer.",
  "No compitas con nadie más que con quien fuiste ayer.",
  "Las cosas buenas también les pasan a quienes insisten.",
  "Tu esfuerzo de hoy no se pierde, se acumula.",
  "Sonríe primero — el buen trato regresa multiplicado.",
  "El camino se hace caminando, y tú ya estás en movimiento.",
  "Hoy es un buen día para hacer bien lo simple.",
  "Detrás de cada dato que registras hay una historia real — trátala con respeto.",
  "No hay prisa que valga más que hacerlo bien.",
  "Ser puntual con tu palabra también es un logro diario.",
  "Cuida los detalles: ahí vive la calidad.",
  "Tu buena actitud puede cambiarle el día a alguien más.",
  "Las grandes metas empiezan con la disciplina de hoy.",
  "No dejes que un mal momento defina todo tu día.",
  "Hoy puedes sorprenderte de lo que sí lograste.",
  "El descanso también es parte del buen trabajo — cuídate.",
  "Ser amable cuesta poco y vale mucho.",
  "Cada campo que llenas bien, ayuda a decisiones reales.",
  "Tu trabajo tiene un impacto más grande del que ves desde aquí.",
  "Los días ordinarios, bien vividos, hacen vidas extraordinarias.",
  "No busques motivación, busca disciplina — la motivación ya llegará sola.",
  "Agradece lo pequeño: suele ser lo más importante.",
  "Hoy, sé la versión más paciente de ti mismo.",
  "El progreso casi nunca se ve de un día para otro, pero está pasando.",
  "Confía: lo que siembras con esfuerzo, se cosecha.",
  "Un buen día empieza con una buena actitud, no con buen clima.",
  "No hay encuesta pequeña cuando se hace con honestidad.",
  "Tu bienestar también cuenta — no lo dejes de lado hoy.",
  "El respeto que das, casi siempre regresa.",
  "Ser constante vale más que ser rápido.",
  "Hoy puedes ser el motivo de una buena noticia para alguien.",
  "La calma también es una herramienta de trabajo.",
  "Cada día que sigues intentando, ya estás ganando.",
  "Lo que haces bien hoy, no necesita repetirse mañana con miedo.",
  "Sé curioso, escucha de verdad — ahí está la mejor información.",
  "No hay mal día que no mejore con un buen propósito.",
  "Tu esfuerzo de campo es la base de decisiones que otros toman en oficina.",
  "Hoy también cuenta, aunque no lo sientas especial.",
  "La empatía es una habilidad profesional, no solo personal.",
  "Vas a encontrar personas difíciles hoy — y también estará bien.",
  "El buen trabajo no busca aplausos, busca resultados honestos.",
  "Que tu paciencia de hoy sea más grande que tu cansancio.",
  "Confía en que estás construyendo algo, aunque no lo veas completo aún.",
  "El detalle que cuidas hoy, alguien lo va a agradecer sin saberlo.",
  "No necesitas un gran día, necesitas un día bien hecho.",
  "Ser profesional también es sonreír cuando no tienes ganas.",
  "Hoy es un buen día para hacer las cosas con cariño.",
  "Cada 'gracias' que recibes hoy, devuélvelo con más esfuerzo mañana.",
  "Lo simple, bien hecho, también es excelencia.",
  "Tu ritmo de hoy no tiene que ser el mismo de ayer — y está bien.",
  "El buen humor también es una herramienta de trabajo.",
  "Nadie recuerda cuánto corriste, sino qué tan bien llegaste.",
  "Hoy alguien confiará en ti solo por cómo lo trates.",
  "El trabajo bien hecho habla más fuerte que cualquier excusa.",
  "Sé la persona que te gustaría encontrarte en un mal día.",
  "Un buen registro de datos hoy, evita un mal problema mañana.",
  "Tu esfuerzo de campo tiene nombre y apellido: el tuyo.",
  "Hoy también es un buen día para aprender algo nuevo.",
  "La honestidad en cada respuesta vale más que la velocidad.",
  "Vas bien. Sigue.",
];

function fraseDelDia() {
  const hoy = new Date();
  const inicioAnio = new Date(hoy.getFullYear(), 0, 0);
  const diaDelAnio = Math.floor((hoy - inicioAnio) / (1000 * 60 * 60 * 24));
  const indice = (hoy.getFullYear() * 366 + diaDelAnio) % FRASES_MOTIVACIONALES.length;
  return FRASES_MOTIVACIONALES[indice];
}

document.addEventListener("DOMContentLoaded", () => {
  const el = document.getElementById("fraseDelDia");
  if (el) el.textContent = fraseDelDia();
});
