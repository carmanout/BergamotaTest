/* ============================================================
   BERGAMOTA — TEST DE ROCK
   Lógica del test: carga las preguntas desde data/preguntas.json,
   baraja el orden de las opciones y calcula cuántos Pokémon
   puede elegir el jugador según los aciertos.

   El resultado se guarda en una cookie tras cada respuesta:
   si la página se recarga (aunque el test quede a medias),
   se muestra directamente el veredicto con lo acumulado.
   ============================================================ */
'use strict';

/* Metadatos de cada set (la dificultad viene del JSON) */
const SETS = {
  facil:   { numero: '01', nombre: 'Calentamiento' },
  normal:  { numero: '02', nombre: 'Plato fuerte' },
  dificil: { numero: '03', nombre: 'El bis' }
};

const LETRAS = ['A', 'B', 'C'];
const PAUSA_MS = 1300;       // pausa tras responder: da tiempo a leer el sello de feedback
const UMBRAL_CINCO = 10;     // 10–20 aciertos → 5 Pokémon
const UMBRAL_SEIS = 21;      // 21+ aciertos   → 6 Pokémon

const COOKIE_NOMBRE = 'bergamota_resultado';
const COOKIE_DIAS = 30;      // duración del veredicto guardado

/* Frases del sello que se estampa al responder */
const FRASES_ACIERTO = ['¡Exacto!', '¡Bien!', '¡Certero!', '¡Eso es!'];
const FRASES_FALLO = ['Fallo', '¡No!', 'Error', '¡Ni de broma!'];

const VEREDICTOS = {
  6: { sello: 'Headliner',    texto: 'Set completo. Sabes de lo que hablas: llegas al combate con el equipo entero. Que tiemble el rival.' },
  5: { sello: 'Telonero',     texto: 'Buen oído, pero te faltó un bis. Irás con cinco Pokémon: suficiente si no te tiembla el pulso.' },
  4: { sello: 'Última fila',  texto: 'Esto era rock, no otra cosa. Cuatro Pokémon y a repasar discografía antes del combate.' }
};

let preguntas = [];
let indice = 0;
let aciertos = 0;
let aciertosPorSet = { facil: 0, normal: 0, dificil: 0 };
let ultimoResultado = '';

const $ = (sel) => document.querySelector(sel);

const el = {
  inicio: $('#pantalla-inicio'),
  test: $('#pantalla-test'),
  resultado: $('#pantalla-resultado'),
  btnEmpezar: $('#btn-empezar'),
  btnCaptura: $('#btn-captura'),
  errorCarga: $('#error-carga'),
  numero: $('#pregunta-numero'),
  numeroGrande: $('#pregunta-numero-grande'),
  total: $('#pregunta-total'),
  set: $('#pregunta-set'),
  marcador: $('#marcador-aciertos'),
  barra: $('#barra-progreso'),
  texto: $('#pregunta-texto'),
  opciones: $('#opciones'),
  anuncio: $('#anuncio'),
  zona: $('#zona-pregunta'),
  feedback: $('#feedback'),
  feedbackTexto: $('#feedback-texto'),
  resAciertos: $('#resultado-aciertos'),
  resTotal: $('#resultado-total'),
  resSello: $('#resultado-sello'),
  resVeredicto: $('#resultado-veredicto'),
  resPokemon: $('#resultado-pokemon'),
  desglose: $('#desglose')
};

/* ---------- Utilidades ---------- */

const dosDigitos = (n) => String(n).padStart(2, '0');
const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* Fisher-Yates: baraja una copia del array */
function mezclar(array) {
  const copia = array.slice();
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function mostrar(pantalla) {
  [el.inicio, el.test, el.resultado].forEach((s) => { s.hidden = s !== pantalla; });
  window.scrollTo(0, 0);
}

/* Limpia el sello de feedback y las animaciones de la zona */
function limpiarFeedback() {
  el.feedback.className = 'feedback';
  el.zona.classList.remove('sacudida');
  el.marcador.classList.remove('pulso');
}

/* ---------- Cookie del resultado ---------- */

function guardarResultado() {
  const datos = encodeURIComponent(JSON.stringify({ a: aciertos, s: aciertosPorSet }));
  const expira = new Date(Date.now() + COOKIE_DIAS * 864e5).toUTCString();
  document.cookie = `${COOKIE_NOMBRE}=${datos};expires=${expira};path=/;SameSite=Lax`;
}

function leerResultado() {
  const coincidencia = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NOMBRE}=([^;]*)`));
  if (!coincidencia) return null;
  try {
    const datos = JSON.parse(decodeURIComponent(coincidencia[1]));
    if (typeof datos.a !== 'number' || typeof datos.s !== 'object' || datos.s === null) return null;
    return datos;
  } catch {
    return null;
  }
}

/* ---------- Carga de preguntas ---------- */

async function cargarPreguntas() {
  try {
    const respuesta = await fetch('data/preguntas.json');
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const datos = await respuesta.json();
    preguntas = datos.preguntas;
    el.total.textContent = preguntas.length;
    el.resTotal.textContent = preguntas.length;
    el.btnEmpezar.disabled = false;
    el.btnEmpezar.textContent = 'Empezar el test';
  } catch (err) {
    el.errorCarga.hidden = false;
    el.btnEmpezar.textContent = 'Sin preguntas';
  }
}

/* ---------- Pantalla de test ---------- */

function pintarPregunta() {
  const p = preguntas[indice];
  const set = SETS[p.dificultad] || { numero: '--', nombre: p.dificultad };
  const num = dosDigitos(indice + 1);

  limpiarFeedback();

  el.numero.textContent = num;
  el.numeroGrande.textContent = num;
  el.set.textContent = `Set ${set.numero} — ${set.nombre}`;
  el.marcador.textContent = dosDigitos(aciertos);
  el.texto.textContent = p.pregunta;

  /* El lector de pantalla oye primero el resultado anterior, luego la pregunta */
  el.anuncio.textContent = `${ultimoResultado ? ultimoResultado + ' ' : ''}Pregunta ${indice + 1} de ${preguntas.length}. ${p.pregunta}`;
  ultimoResultado = '';

  /* Baraja las opciones manteniendo la referencia a la correcta */
  const barajadas = mezclar(p.opciones.map((texto, i) => ({ texto, correcta: i === p.correcta })));

  el.opciones.innerHTML = '';
  const botones = [];

  barajadas.forEach((op, i) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'opcion';

    const letra = document.createElement('span');
    letra.className = 'letra';
    letra.setAttribute('aria-hidden', 'true');
    letra.textContent = `${LETRAS[i]}.`;

    const texto = document.createElement('span');
    texto.textContent = op.texto;

    boton.append(letra, texto);
    boton.addEventListener('click', () => elegir(boton, op.correcta, botones));
    botones.push(boton);
    el.opciones.appendChild(boton);
  });
}

function elegir(boton, esCorrecta, botones) {
  botones.forEach((b) => { b.disabled = true; });

  if (esCorrecta) {
    aciertos++;
    aciertosPorSet[preguntas[indice].dificultad]++;
    boton.classList.add('es-correcta');
  } else {
    boton.classList.add('es-incorrecta');
    /* Revela cuál era la correcta */
    const p = preguntas[indice];
    const correctaTexto = p.opciones[p.correcta];
    const botonCorrecto = botones.find((b) => b.lastElementChild.textContent === correctaTexto);
    if (botonCorrecto) botonCorrecto.classList.add('es-correcta');
  }

  ultimoResultado = esCorrecta ? 'Correcto.' : 'Incorrecto.';
  pintarFeedback(esCorrecta);

  el.marcador.textContent = dosDigitos(aciertos);
  el.barra.style.width = `${((indice + 1) / preguntas.length) * 100}%`;

  /* Cada respuesta queda guardada: cerrar la página equivale a entregar el test */
  guardarResultado();

  setTimeout(siguiente, PAUSA_MS);
}

/* Sello estampado: tinta si aciertas, rojo + sacudida si fallas */
function pintarFeedback(esCorrecta) {
  el.feedbackTexto.textContent = azar(esCorrecta ? FRASES_ACIERTO : FRASES_FALLO);
  el.feedback.className = `feedback activo ${esCorrecta ? 'acierto' : 'fallo'}`;
  if (esCorrecta) {
    el.marcador.classList.add('pulso');
  } else {
    el.zona.classList.add('sacudida');
  }
}

function siguiente() {
  indice++;
  if (indice >= preguntas.length) {
    terminar();
  } else {
    pintarPregunta();
  }
}

/* ---------- Veredicto ---------- */

function pokemonPermitidos() {
  if (aciertos >= UMBRAL_SEIS) return 6;
  if (aciertos >= UMBRAL_CINCO) return 5;
  return 4;
}

function terminar() {
  guardarResultado();
  mostrarResultado();
}

function mostrarResultado() {
  limpiarFeedback();

  const pokemon = pokemonPermitidos();
  const veredicto = VEREDICTOS[pokemon];

  el.resAciertos.textContent = aciertos;
  el.resTotal.textContent = preguntas.length || 30;
  el.resSello.textContent = veredicto.sello;
  el.resVeredicto.textContent = veredicto.texto;
  el.resPokemon.textContent = pokemon;

  /* Desglose por set; si el JSON no cargó, se asume el formato original de 10 */
  el.desglose.innerHTML = '';
  Object.entries(SETS).forEach(([clave, set]) => {
    const totalSet = preguntas.length
      ? preguntas.filter((p) => p.dificultad === clave).length
      : 10;
    const li = document.createElement('li');
    const nombre = document.createElement('span');
    nombre.textContent = `Set ${set.numero} — ${set.nombre}`;
    const cuenta = document.createElement('span');
    cuenta.textContent = `${aciertosPorSet[clave] || 0} / ${totalSet}`;
    li.append(nombre, cuenta);
    el.desglose.appendChild(li);
  });

  mostrar(el.resultado);
}

/* ---------- Captura descargable del veredicto ---------- */

async function descargarCaptura() {
  if (typeof html2canvas === 'undefined') {
    el.btnCaptura.textContent = 'No se pudo cargar el capturador';
    return;
  }

  el.btnCaptura.disabled = true;
  el.btnCaptura.textContent = 'Capturando…';
  el.btnCaptura.style.visibility = 'hidden'; // el botón no sale en la foto

  try {
    const lienzo = await html2canvas(el.resultado, { backgroundColor: '#efe7d6', scale: 2 });
    const enlace = document.createElement('a');
    enlace.download = `bergamota-rock-${aciertos}-de-${preguntas.length || 30}.png`;
    enlace.href = lienzo.toDataURL('image/png');
    enlace.click();
    el.btnCaptura.style.visibility = '';
    el.btnCaptura.textContent = '¡Captura descargada!';
  } catch (err) {
    el.btnCaptura.style.visibility = '';
    el.btnCaptura.textContent = 'No se pudo capturar';
  } finally {
    setTimeout(() => {
      el.btnCaptura.disabled = false;
      el.btnCaptura.textContent = 'Descargar captura';
    }, 1800);
  }
}

/* ---------- Arranque ---------- */

function empezar() {
  indice = 0;
  aciertos = 0;
  aciertosPorSet = { facil: 0, normal: 0, dificil: 0 };
  el.barra.style.width = '0';
  mostrar(el.test);
  pintarPregunta();
}

el.btnEmpezar.addEventListener('click', empezar);
el.btnCaptura.addEventListener('click', descargarCaptura);

/* Si ya hay un veredicto guardado (test terminado o abandonado),
   se salta la portada y se muestra directamente el resultado */
async function iniciar() {
  await cargarPreguntas();
  const guardado = leerResultado();
  if (guardado) {
    aciertos = guardado.a;
    aciertosPorSet = { facil: 0, normal: 0, dificil: 0, ...guardado.s };
    mostrarResultado();
  }
}

iniciar();
