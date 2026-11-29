/* ============================================================
   BERGAMOTA — TEST DE ROCK
   Lógica del test: carga las preguntas desde data/preguntas.json,
   baraja el orden de las opciones y calcula cuántos Pokémon
   puede elegir el jugador según los aciertos.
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

/* Frases del sello que se estampa al responder */
const FRASES_ACIERTO = ['¡Exacto!', '¡Bien!', '¡Perfecto!', '¡Eso es!'];
const FRASES_FALLO = ['Fallo', '¡No!', 'Error', '¡Ni de broma!'];

const VEREDICTOS = {
  6: { sello: 'Headliner',    texto: 'Set completo. Sabes de lo que hablas: llegas al combate con el equipo entero. Que tiemble el rival.' },
  5: { sello: 'Telonero',     texto: 'Buen oído, pero te faltó un bis. Irás con cinco Pokémon: suficiente si no te tiembla el pulso.' },
  4: { sello: 'Última fila',  texto: 'Esto era rock, no otra cosa. Cuatro Pokémon y a repasar discografía antes del combate.' }
};

let preguntas = [];
let indice = 0;
let aciertos = 0;
let aciertosPorSet = {};
let ultimoResultado = '';

const $ = (sel) => document.querySelector(sel);

const el = {
  inicio: $('#pantalla-inicio'),
  test: $('#pantalla-test'),
  resultado: $('#pantalla-resultado'),
  btnEmpezar: $('#btn-empezar'),
  btnReintentar: $('#btn-reintentar'),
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
  limpiarFeedback();

  const pokemon = pokemonPermitidos();
  const veredicto = VEREDICTOS[pokemon];

  el.resAciertos.textContent = aciertos;
  el.resSello.textContent = veredicto.sello;
  el.resVeredicto.textContent = veredicto.texto;
  el.resPokemon.textContent = pokemon;

  /* Desglose por set, con los totales reales del JSON */
  el.desglose.innerHTML = '';
  Object.entries(SETS).forEach(([clave, set]) => {
    const totalSet = preguntas.filter((p) => p.dificultad === clave).length;
    if (totalSet === 0) return;
    const li = document.createElement('li');
    const nombre = document.createElement('span');
    nombre.textContent = `Set ${set.numero} — ${set.nombre}`;
    const cuenta = document.createElement('span');
    cuenta.textContent = `${aciertosPorSet[clave]} / ${totalSet}`;
    li.append(nombre, cuenta);
    el.desglose.appendChild(li);
  });

  mostrar(el.resultado);
}

/* ---------- Arranque y reinicio ---------- */

function empezar() {
  indice = 0;
  aciertos = 0;
  aciertosPorSet = Object.keys(SETS).reduce((acc, k) => ({ ...acc, [k]: 0 }), {});
  el.barra.style.width = '0';
  mostrar(el.test);
  pintarPregunta();
}

el.btnEmpezar.addEventListener('click', empezar);
el.btnReintentar.addEventListener('click', empezar);

cargarPreguntas();
