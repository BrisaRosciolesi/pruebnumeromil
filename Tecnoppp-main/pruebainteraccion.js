// codigo con comentarios d bri y lu
// + integración de audio (micrófono) para lluvia reactiva

// ====================================================
// CONFIGURACIÓN DE AUDIO
// ====================================================
let AMP_MIN = 0.030;  // umbral mínimo: por debajo de esto la voz se considera "lejana"
let AMP_MAX = 0.2;    // amplitud máxima esperada
let AMORTIGUACION = 0.85; // factor de suavizado del GestorSenial (más cerca de 1 = más suave/lento)

let UMBRAL_GRAVES = 0.55; // subido para evitar falsos positivos al inicio
let UMBRAL_AGUDOS = 0.55; // subido para evitar falsos positivos al inicio

//----MICROFONO----
let mic;

//----FFT----
let fft;

//-----AMPLITUD-----
let amp = 0;          // amplitud filtrada actual

// Estados de sonido
let vozLejana = true;         // true cuando la voz está lejana / silencio
let antesVozLejana = true;    // memoria del estado anterior

//-----FRECUENCIAS-----
let hayGraves = false; // ESTADO: hay suficiente energía grave
let hayAgudos = false; // ESTADO: hay suficiente energía aguda

//----GESTOR----
let gestorAmp;
let gestorGraves;
let gestorAgudos;

// ---- Warmup: ignorar frecuencias los primeros frames ----
// Evita que el micrófono dispare graves/agudos al arrancar
let frameWarmup = 0;
let WARMUP_FRAMES = 60; // ~1 segundo a 60fps


// ====================================================
// VARIABLES ORIGINALES
// ====================================================
let manchas = [];
let puntosDibujados = [];
let totalManchas = 13;

let fondoGuardado = null;
let capaManchitas = null;
let capaPintura = null;

let lloviendo = false;
let velocidadLluvia = 15;

let teclaA = false;
let teclaS = false;

let iniciaPintura;
let cantElipses = 0;
let elipsesMax = 40;
let sentido = 1;
let posA = 0;
let direccionA = 1;
let posS = 0;
let direccionS = -1;


// ====================================================
// PRELOAD
// ====================================================
function preload() {
  for (let i = 0; i < totalManchas; i++) {
    manchas.push(loadImage(`Assets/mancha${i}.png`));
  }
}


// ====================================================
// SETUP
// ====================================================
function setup() {
  createCanvas(700, 900);
  noStroke();

  capaManchitas = createGraphics(700, 900);
  capaManchitas.noStroke();

  capaPintura = createGraphics(700, 900);
  capaPintura.noStroke();

  iniciaPintura = height * 0.40;
  posA          = height * 0.40;
  posS          = height * 0.70;

  fondo();
  capaBordo();
  capaRosa();
  capaCrema();
  textura();

  fondoGuardado = get();
  dibujarManchas();

  // ----MICROFONO----
  mic = new p5.AudioIn();
  mic.start();

  // ----FFT----
  fft = new p5.FFT();
  fft.setInput(mic);

  // ----GESTORES----
  gestorAmp = new GestorSenial(AMP_MIN, AMP_MAX);
  gestorAmp.f = AMORTIGUACION;

  gestorGraves = new GestorSenial(0.0, 0.3);
  gestorGraves.f = AMORTIGUACION;

  gestorAgudos = new GestorSenial(0.0, 0.3);
  gestorAgudos.f = AMORTIGUACION;

  userStartAudio();
}


// ====================================================
// DRAW
// ====================================================
function draw() {

  // ---- Warmup: esperar que el micrófono se estabilice ----
  frameWarmup++;

  // ---- Lectura y filtrado de amplitud (corre SIEMPRE) ----
  gestorAmp.actualizar(mic.getLevel());
  amp = gestorAmp.filtrada;

  // ---- Lectura y filtrado de frecuencias ----
  fft.analyze();
  gestorGraves.actualizar( fft.getEnergy("bass") / 255.0 );
  gestorAgudos.actualizar( fft.getEnergy("treble") / 255.0 );

  // Durante el warmup, forzar graves y agudos a false
  // para que no pinten mientras el micrófono se acomoda
  if (frameWarmup < WARMUP_FRAMES) {
    hayGraves = false;
    hayAgudos = false;
  } else {
    // Graves tiene prioridad: si hay graves activos, agudos queda false
    // (no pueden funcionar los dos a la vez)
    hayGraves = gestorGraves.filtrada > UMBRAL_GRAVES;
    hayAgudos = !hayGraves && (gestorAgudos.filtrada > UMBRAL_AGUDOS);
  }

  // ---- Estado de voz: lejana o cercana ----
  vozLejana = amp < AMP_MIN;

  // EVENTO: transición cercana → lejana (la voz se alejó)
  let seAlejoLaVoz  = !vozLejana && antesVozLejana;

  // EVENTO: transición lejana → cercana (la voz apareció)
  let seAcercoLaVoz = vozLejana && !antesVozLejana;

  // ---- Control de lluvia ----
  // Lluvia: activa cuando la voz está CERCANA
  // Se detiene cuando la voz está LEJANA
  // Las teclas y las frecuencias NO interfieren con la lluvia
  if (seAlejoLaVoz) {
    lloviendo = true;
  }
  if (seAcercoLaVoz && lloviendo) {
    lloviendo = false;
  }

  antesVozLejana = vozLejana;


  // ---- Lluvia (puede correr al mismo tiempo que pintura de frecuencias) ----
  if (lloviendo) {
    image(fondoGuardado, 0, 0);
    image(capaPintura, 0, 0);

    for (let p of puntosDibujados) {
      p.y += velocidadLluvia;
      if (p.y > height) p.y = -p.h;

      tint(255, p.alfa);
      push();
      translate(p.x, p.y);
      image(p.img, 0, 0, p.w, p.h);
      pop();
    }
    noTint();

    // Si hay pintura de frecuencias activa, igual dibujamos encima
    // (continuamos sin return para que el bloque de pintura también corra)
    if (!teclaA && !hayGraves && !teclaS && !hayAgudos) {
      return; // solo cortamos si no hay nada más que dibujar
    }
  }

  // ---- Pintura bordo: tecla A O graves (cualquiera activa, independiente de la lluvia) ----
  if (teclaA || hayGraves) {
    for (let i = 0; i < 10; i++) {
      let x = random(-100, width + 100);
      let y = random(iniciaPintura, iniciaPintura + 40);
      let alpha = random(2, 10);
      capaPintura.fill(random(92, 128), random(10, 30), random(18, 48), alpha);
      capaPintura.ellipse(x, y, random(40, 180), random(20, 80));
    }
    actualizarPintura();
    redibujarManchitas();
  }

  // ---- Pintura blanca: tecla S O agudos (solo si NO hay graves activos) ----
  if (teclaS || hayAgudos) {
    for (let i = 0; i < 10; i++) {
      let x = random(-100, width + 100);
      let y = random(iniciaPintura, iniciaPintura + 10);
      capaPintura.fill(250, 237, 235, random(4, 10));
      capaPintura.ellipse(x, y, random(40, 180), random(20, 80));
    }
    for (let i = 0; i < 20; i++) {
      let x = random(-100, width + 100);
      let y = random(iniciaPintura, iniciaPintura + 10);
      capaPintura.fill(238, 225, 210, random(2, 10));
      capaPintura.ellipse(x, y, random(40, 180), random(20, 80));
    }
    actualizarPintura();
    redibujarManchitas();
  }

  // Si hay lluvia Y hubo pintura, redibujar todo junto
  if (lloviendo) {
    image(fondoGuardado, 0, 0);
    image(capaPintura, 0, 0);
    for (let p of puntosDibujados) {
      tint(255, p.alfa);
      push();
      translate(p.x, p.y);
      image(p.img, 0, 0, p.w, p.h);
      pop();
    }
    noTint();
  }
}


// ====================================================
// MANCHAS
// ====================================================
function dibujarManchas() {
  puntosDibujados = [];

  let intentosTotales = 300000;

  for (let i = 0; i < intentosTotales; i++) {
    let x = random(width);
    let y = random(height);

    let tamBase = 14;
    let tamW = tamBase + random(-1, 1);
    let tamH = tamW * 1.8;

    let radioSeguridadW = (tamW / 2) + 0.1;
    let radioSeguridadH = (tamH / 2) + 0.1;

    if (esPosicionValida(x, y, radioSeguridadW, radioSeguridadH)) {
      let alfa = random(40, 130);
      let img = random(manchas);

      puntosDibujados.push({
        x: x,
        y: y,
        rw: radioSeguridadW,
        rh: radioSeguridadH,
        w: tamW,
        h: tamH,
        alfa: alfa,
        img: img
      });
    }
  }
  redibujarManchitas();
}

function redibujarManchitas() {
  capaManchitas.clear();
  for (let p of puntosDibujados) {
    capaManchitas.tint(255, p.alfa);
    capaManchitas.push();
    capaManchitas.translate(p.x, p.y);
    capaManchitas.image(p.img, 0, 0, p.w, p.h);
    capaManchitas.pop();
  }
  capaManchitas.noTint();

  image(fondoGuardado, 0, 0);
  image(capaPintura, 0, 0);
  image(capaManchitas, 0, 0);
}

function esPosicionValida(nx, ny, nrw, nrh) {
  for (let p of puntosDibujados) {
    if (abs(nx - p.x) < (nrw + p.rw) && abs(ny - p.y) < (nrh + p.rh)) {
      return false;
    }
  }
  return true;
}

function actualizarPintura() {
  cantElipses += 20;
  if (cantElipses >= elipsesMax) {
    cantElipses = 0;
    iniciaPintura += 10 * sentido;
    if (iniciaPintura >= height) { sentido = -1; }
    if (iniciaPintura <= 0)      { sentido =  1; }
  }
}


// ====================================================
// CAPAS DE FONDO
// ====================================================
function fondo() {
  background(238, 225, 210);
}

function capaBordo() {
  for (let i = 0; i < 6000; i++) {
    let x = random(width);
    let y = random(-30, height * 0.60);
    let alpha = map(y, -30, height * 0.60, 62, 8);
    fill(random(92, 128), random(10, 30), random(18, 48), alpha);
    ellipse(x, y, random(20, 90), random(12, 45));
  }
  for (let i = 0; i < 4000; i++) {
    let x = random(width);
    let y = random(0, height * 0.42);
    let alpha = map(y, 0, height * 0.42, 38, 2);
    fill(random(105, 150), random(18, 45), random(30, 68), alpha);
    ellipse(x, y, random(35, 160), random(18, 70));
  }
  for (let i = 0; i < 1800; i++) {
    let x = random(width);
    let y = random(height * 0.38, height * 0.82);
    let alpha = map(y, height * 0.38, height * 0.82, 9, 1);
    fill(random(130, 155), random(30, 55), random(45, 75), alpha);
    ellipse(x, y, random(45, 190), random(22, 85));
  }
}

function capaRosa() {
  for (let i = 0; i < 1200; i++) {
    let x = random(width);
    let y = random(height * 0.52, height * 0.92);
    let alpha = map(y, height * 0.52, height * 0.92, 16, 3);
    fill(183, 96, 90, alpha);
    ellipse(x, y, random(55, 220), random(28, 100));
  }
}

function capaCrema() {
  for (let i = 0; i < 2000; i++) {
    let x = random(width);
    let y = random(height * 0.62, height);
    let alpha = map(y, height * 0.62, height, 3, 18);
    fill(random(235, 248), random(220, 235), random(208, 225), alpha);
    ellipse(x, y, random(70, 270), random(35, 125));
  }
  for (let i = 0; i < 500; i++) {
    let x = random(width);
    let y = random(height * 0.60, height);
    let alpha = map(y, height * 0.60, height, 12, 2);
    fill(205, 148, 158, alpha);
    ellipse(x, y, random(50, 190), random(6, 20));
  }
}

function textura() {
  noStroke();
  for (let i = 0; i < 20000; i++) {
    fill(255, random(2, 8));
    rect(random(width), random(height), 1, 1);
    fill(0, random(1, 4));
    rect(random(width), random(height), 1, 1);
  }
}


// ====================================================
// INTERACCIONES
// ====================================================
function mousePressed() {
  dibujarManchas();
}

function keyPressed() {

  // R: reset completo
  if (key === 'r' || key === 'R') {
    iniciaPintura = height * 0.40;
    posA          = height * 0.40;
    posS          = height * 0.70;
    cantElipses = 0;
    sentido = 1;
    lloviendo = false;
    frameWarmup = 0; // reiniciar warmup también
    capaPintura.clear();
    fondo();
    capaBordo();
    capaRosa();
    capaCrema();
    textura();
    fondoGuardado = get();
    dibujarManchas();
  }

  // G: override manual de lluvia
  else if (key === 'g' || key === 'G') {
    lloviendo = !lloviendo;
  }

  else if (key === 't' || key === 'T') {
    for (let p of puntosDibujados) {
      p.alfa = random(25, 130);
    }
    redibujarManchitas();
  }

  // Tecla A: pintura bordo manual (NO frena la lluvia)
  else if (key === 'a' || key === 'A') {
    iniciaPintura = posA;
    sentido = direccionA;
    teclaA = true;
  }

  // Tecla S: pintura blanca manual (NO frena la lluvia, NO activa si hay graves)
  else if (key === 's' || key === 'S') {
    // Si hay graves activos, la tecla S no hace nada (exclusión mutua)
    if (!teclaA && !hayGraves) {
      iniciaPintura = posS;
      sentido = direccionS;
      teclaS = true;
    }
  }
}

function keyReleased() {
  if (key === 'a' || key === 'A') {
    posA = iniciaPintura;
    direccionA = sentido;
    teclaA = false;
  }
  if (key === 's' || key === 'S') {
    posS = iniciaPintura;
    direccionS = sentido;
    teclaS = false;
  }
}
