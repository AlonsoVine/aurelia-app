// figura.mjs — «Lámina de taller»: el Hombre de Vitruvio dibujado a sanguina con las medidas reales de quien lo mira.
// Módulo puro, sin dependencias. geometria() convierte centímetros en anatomía; svg() la dibuja como una lámina.

export const ZONAS = {
  cuello: "Cuello", pecho: "Pecho", biceps: "Bíceps", cintura: "Cintura",
  cadera: "Cadera", gluteo: "Glúteo", cuadriceps: "Cuádriceps", gemelo: "Gemelo",
};
export const MEDIA = {
  hombre: { cuello: 38, pecho: 98, biceps: 32, cintura: 86, cadera: 97, gluteo: 99, cuadriceps: 56, gemelo: 37 },
  mujer: { cuello: 32, pecho: 90, biceps: 28, cintura: 74, cadera: 98, gluteo: 100, cuadriceps: 55, gemelo: 35 },
};
const LIMITES = {
  cuello: [26, 56], pecho: [65, 165], biceps: [18, 56], cintura: [50, 160],
  cadera: [65, 170], gluteo: [65, 170], cuadriceps: [32, 90], gemelo: [24, 56],
};

// Lámina: 400 × 410 unidades; 1 cm = 1,25 unidades para todos, así que la altura dibuja el cuadrado tal cual.
export const VIEWBOX = [400, 410];
const VW = 400, VH = 410, CX = 200, CY = 208, K = 1.25;
const NAV = 0.393;              // el ombligo, centro del círculo: radio = (1 − NAV)·altura ≈ 0.607·altura

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const f1 = (n) => (Math.round(n * 10) / 10).toString();
const fmt = (n) => (Number(n) || 0).toLocaleString("es-ES", { maximumFractionDigits: 1 });

// Medio ancho de frente de una sección elíptica: perímetro ≈ π(a+b); r = ancho/fondo.
const medioAncho = (perimetro, r) => (perimetro / Math.PI) * (r / (1 + r));

/* ───────────────────────────── canon de Leonardo ───────────────────────────── */
// La figura de pie y de frente del dibujo de Venecia (c. 1490), como datos. Todo en fracciones de la altura H:
// f = altura desde la coronilla; x = medio ancho desde la línea media. Del texto que Leonardo copia de Vitruvio:
// coronilla→barbilla 1/8 · cara 1/10 · hombros 1/4 de ancho · codo→punta de la mano 1/5 · codo→axila 1/8 ·
// mano 1/10 · pie 1/7 · suelo→bajo la rodilla 1/4 · genitales 1/2 · pezones 1/4 desde arriba · ombligo, centro.
// Las anchuras, de la forma del dibujo: atlético, cintura marcada, muslos que se tocan arriba, rodillas finas,
// pantorrillas que se separan, tobillos finos. La mujer es la variante del mismo método.
const CANON = {
  hombre: {
    cabeza: 1 / 8, anchoCabeza: 1,      // coronilla → barbilla
    hombro: 1 / 8,                      // medio ancho de hombros: 1/4 de H entre los dos deltoides
    deltoide: 0.034,
    // Cuello: sube recto hasta bajo la oreja (f 0,07, dentro de la cabeza) y la mandíbula lo monta.
    cuello: [[0.07, 0.0305], [0.1, 0.0322], [0.125, 0.0335], [0.137, 0.0345]],
    axila: 0.104,
    // Tronco bajo la axila: pezones a 1/4, ombligo (cintura), cresta ilíaca, cadera y trocánter a 1/2.
    tronco: [[0.252, 0.101], [0.29, 0.095], [0.33, 0.087], [0.365, 0.0815], [0.393, 0.0805], [0.425, 0.085], [0.455, 0.092], [0.5, 0.097]],
    // Pierna: [f, eje, fuera, dentro]: eje desde la línea media; fuera y dentro, medios anchos desde el eje.
    // Bajo la rodilla a 3/4 de H (1/4 desde el suelo); gemelo externo alto, interno bajo; maléolo interno más alto.
    pierna: [
      [0.468, 0.052, 0.042, 0.05], [0.5, 0.052, 0.046, 0.05], [0.56, 0.052, 0.047, 0.05], [0.62, 0.05, 0.046, 0.046],
      [0.67, 0.044, 0.036, 0.0355], [0.725, 0.038, 0.027, 0.029], [0.75, 0.0395, 0.0275, 0.027], [0.775, 0.0415, 0.0345, 0.029],
      [0.805, 0.0425, 0.032, 0.0375], [0.85, 0.041, 0.026, 0.025], [0.9, 0.038, 0.0195, 0.019], [0.925, 0.0365, 0.0165, 0.018],
      [0.945, 0.0355, 0.0172, 0.0205], [0.955, 0.0355, 0.0182, 0.02],
    ],
    // Brazo: [tramo, q, arriba, abajo]; tramo 0 hombro→codo, 1 codo→muñeca (1/10 de H), 2 la mano (1/10 de H).
    brazo: [
      [0, 0.25, 0.0285, 0.0295], [0, 0.42, 0.0295, 0.031], [0, 0.7, 0.026, 0.0265], [1, 0, 0.023, 0.0225],
      [1, 0.18, 0.026, 0.0255], [1, 0.55, 0.0215, 0.0205], [1, 1, 0.0159, 0.0157],
      [2, 0.18, 0.017, 0.0168], [2, 0.52, 0.0183, 0.018], [2, 0.8, 0.016, 0.015], [2, 0.95, 0.0085, 0.0075],
    ],
  },
  mujer: {
    cabeza: 0.97 / 8, anchoCabeza: 0.94,
    hombro: 0.108, deltoide: 0.028,
    cuello: [[0.072, 0.0275], [0.1, 0.0288], [0.125, 0.0298], [0.14, 0.031]],
    axila: 0.096,
    tronco: [[0.272, 0.094], [0.31, 0.084], [0.345, 0.0755], [0.37, 0.0735], [0.393, 0.0765], [0.425, 0.091], [0.452, 0.103], [0.5, 0.109]],
    pierna: [
      [0.468, 0.056, 0.044, 0.054], [0.5, 0.056, 0.053, 0.054], [0.56, 0.056, 0.052, 0.054], [0.62, 0.0525, 0.0475, 0.0495],
      [0.67, 0.0465, 0.041, 0.039], [0.725, 0.039, 0.029, 0.0298], [0.75, 0.039, 0.0285, 0.027], [0.775, 0.0405, 0.0335, 0.0305],
      [0.805, 0.0415, 0.0325, 0.038], [0.85, 0.0395, 0.0255, 0.025], [0.9, 0.0365, 0.017, 0.0168], [0.925, 0.035, 0.0148, 0.016],
      [0.945, 0.034, 0.015, 0.0182], [0.955, 0.034, 0.0168, 0.0178],
    ],
    brazo: [
      [0, 0.25, 0.0255, 0.0265], [0, 0.42, 0.0262, 0.0278], [0, 0.7, 0.0232, 0.0238], [1, 0, 0.0207, 0.0201],
      [1, 0.18, 0.0233, 0.0226], [1, 0.55, 0.0192, 0.0184], [1, 1, 0.0142, 0.0138],
      [2, 0.18, 0.0153, 0.0151], [2, 0.52, 0.0164, 0.016], [2, 0.8, 0.0144, 0.0134], [2, 0.95, 0.0076, 0.0066],
    ],
  },
};
// Separación mínima de la cara interna de cada pierna a la línea media (fracción de H): muslos que se tocan,
// rodillas casi juntas, pantorrillas separadas, tobillos casi juntos.
const HUECO = {
  hombre: [[0.5, 0.003], [0.53, 0.0068], [0.58, 0.0098], [0.64, 0.009], [0.69, 0.0062], [0.725, 0.0038], [0.8, 0.0058], [0.9, 0.0055], [0.955, 0.006]],
  mujer: [[0.5, 0.0025], [0.53, 0.0058], [0.58, 0.0082], [0.64, 0.0075], [0.69, 0.005], [0.725, 0.0032], [0.8, 0.0052], [0.9, 0.0055], [0.955, 0.0058]],
};

// Interpolación lineal en una tabla [[f, v…]] (columna k) y suave (smoothstep) entre claves [[f, v]].
const tabla = (t, f, k = 1) => {
  if (f <= t[0][0]) return t[0][k];
  for (let i = 1; i < t.length; i++) if (f <= t[i][0]) return lerp(t[i - 1][k], t[i][k], (f - t[i - 1][0]) / (t[i][0] - t[i - 1][0]));
  return t[t.length - 1][k];
};
const suave = (cl, f) => {
  if (f <= cl[0][0]) return cl[0][1];
  for (let i = 1; i < cl.length; i++) if (f <= cl[i][0]) { const t = (f - cl[i - 1][0]) / (cl[i][0] - cl[i - 1][0]); return lerp(cl[i - 1][1], cl[i][1], t * t * (3 - 2 * t)); }
  return cl[cl.length - 1][1];
};
const smax = (a, b, k) => (a + b + Math.sqrt((a - b) ** 2 + k * k)) / 2;   // máximo sin esquina

/* ───────────────────────────── geometría ───────────────────────────── */

export function geometria(medidas = {}, alturaCm = 175, sexo = "hombre") {
  const mujer = sexo === "mujer";
  const H = clamp(Number(alturaCm) || (mujer ? 164 : 177), 140, 215);
  const base = MEDIA[mujer ? "mujer" : "hombre"];
  const m = {};
  for (const z of Object.keys(ZONAS)) {
    const v = Number(medidas?.[z]);
    m[z] = clamp(Number.isFinite(v) && v > 0 ? v : base[z], ...LIMITES[z]);
  }
  const u = H / 178;                                   // escala de lo óseo (no depende de contornos)
  const g = { H, sexo: mujer ? "mujer" : "hombre", m, u };
  const K0 = CANON[g.sexo];

  // Secciones: cada contorno da el ancho de su parte. El tronco es más ancho que hondo; la tripa se redondea.
  const r0 = { cuello: 1.05, pecho: mujer ? 1.32 : 1.4, cintura: mujer ? 1.38 : 1.3, cadera: mujer ? 1.48 : 1.4, gluteo: mujer ? 1.46 : 1.36, biceps: 1.06, cuadriceps: 1.08, gemelo: 1.12 };
  g.cuello = medioAncho(m.cuello, r0.cuello);
  g.pecho = medioAncho(m.pecho, r0.pecho);
  g.cintura = medioAncho(m.cintura, r0.cintura - clamp((m.cintura - (mujer ? 75 : 86)) / 200, 0, 0.08));
  g.tripa = clamp((m.cintura / m.pecho - (mujer ? 0.8 : 0.84)) / 0.14, 0, 1);   // 0 atlético · 1 barriga
  g.cadera = medioAncho(m.cadera, r0.cadera);
  g.gluteo = medioAncho(m.gluteo, r0.gluteo);
  g.biceps = medioAncho(m.biceps, r0.biceps);
  g.muslo = medioAncho(m.cuadriceps, r0.cuadriceps);
  g.gemelo = medioAncho(m.gemelo, r0.gemelo);
  g.r = { cuello: 1.05, pecho: mujer ? 1.32 : 1.4, cintura: 1.3, cadera: 1.4, gluteo: 1.4, biceps: 1.06, cuadriceps: 1.08, gemelo: 1.12 };

  // Alturas (desde la coronilla) de cada cinta.
  g.y = {
    cuello: 0.142 * H, pecho: (mujer ? 0.272 : 0.252) * H, cintura: NAV * H,
    cadera: (mujer ? 0.452 : 0.455) * H, gluteo: 0.5 * H,
    cuadriceps: 0.6 * H, gemelo: 0.8 * H,
  };

  // Medidas del hombre de Leonardo: su medio ancho en cada zona (fracción de H) y su contorno con el mismo
  // modelo elíptico, invertido. ρ = medio ancho del usuario / medio ancho del canon.
  const fila = () => K0.pierna.map(([ff, c, a, b]) => [ff, (a + b) / 2]);
  const biceps = K0.brazo[1];
  const xc = {
    cuello: K0.cuello[K0.cuello.length - 1][1], pecho: tabla(K0.tronco, g.y.pecho / H), cintura: tabla(K0.tronco, NAV),
    cadera: tabla(K0.tronco, g.y.cadera / H), gluteo: tabla(K0.tronco, 0.5), biceps: (biceps[2] + biceps[3]) / 2,
    cuadriceps: tabla(fila(), 0.6), gemelo: tabla(fila(), 0.8),
  };
  const medio = { cuello: g.cuello, pecho: g.pecho, cintura: g.cintura, cadera: g.cadera, gluteo: g.gluteo, biceps: g.biceps, cuadriceps: g.muslo, gemelo: g.gemelo };
  g.canon = {}; g.rho = {};
  for (const z of Object.keys(ZONAS)) {
    g.canon[z] = Math.round(xc[z] * H * Math.PI * (1 + r0[z]) / r0[z] * 10) / 10;   // cm del canon a esta altura
    g.rho[z] = medio[z] / (xc[z] * H);
  }
  const ρ = g.rho;
  // Lo óseo escala con la altura y un poco con el músculo vecino.
  const ρh = 1 + 0.35 * (ρ.pecho - 1) + 0.25 * (ρ.biceps - 1);
  const ρd = 1 + 0.65 * (ρ.biceps - 1) + 0.15 * (ρ.pecho - 1);
  const ρk = 1 + 0.3 * ((ρ.cuadriceps + ρ.gemelo) / 2 - 1), ρt = 1 + 0.12 * (ρ.gemelo - 1);
  const ρc = 1 + 0.3 * (ρ.biceps - 1), ρf = 1 + 0.55 * (ρ.biceps - 1), ρm = 1 + 0.08 * (ρ.biceps - 1);

  // Esqueleto y articulaciones.
  g.cabeza = K0.cabeza * H;                                   // coronilla → barbilla
  g.hombro = Math.max(K0.hombro * H * ρh, g.pecho * 1.04 + 1.2 * u, g.cuello + 7 * u);
  g.deltoide = K0.deltoide * H * ρd;
  g.yBrazo = (mujer ? 0.179 : 0.172) * H + g.deltoide;                    // el borde de arriba del brazo sigue la línea del hombro
  g.jBrazo = [g.hombro - g.deltoide * 0.85, g.yBrazo];
  g.largoBrazo = H / 2 - g.jBrazo[0];                    // envergadura = altura

  // Tronco reescalado (lado derecho): canon × ρ(f), con ρ suave entre las alturas de las cintas.
  const clT = [[g.y.pecho / H, ρ.pecho], [NAV, ρ.cintura], [g.y.cadera / H, ρ.cadera], [0.5, ρ.gluteo]];
  const clP = [[0.5, ρ.gluteo], [0.6, ρ.cuadriceps], [0.725, ρk], [0.8, ρ.gemelo], [0.93, ρt]];
  const ejeDe = (f, c, a, A) => c * H + (A - a * H) * (A > a * H ? 0.35 : 0.85) * (f < 0.7 ? 1 : 0.4);
  // Si el muslo es más ancho que la cadera, la cadera lo acompaña (sin cintura entre cadera y muslo).
  const tronco0 = (f) => tabla(K0.tronco, f) * H * suave(clT, f);
  const muslo = Math.max(...K0.pierna.slice(2, 4).map(([f, c, a]) => { const A = a * H * suave(clP, f); return ejeDe(f, c, a, A) + A; }));
  const falta = Math.max(0, muslo - 0.4 * u - tronco0(0.5));
  // De la cintura (ombligo) a la ingle, una sola curva convexa con lo más ancho a la altura de la ingle.
  const w0 = tronco0(NAV), G = Math.max(tronco0(0.5), tronco0(g.y.cadera / H) * 1.01, w0 + 0.6 * u, muslo - 0.4 * u);
  g.troncoX = (f) => f <= NAV ? tronco0(f) : w0 + (G - w0) * Math.sin(Math.min(1, (f - NAV) / (0.5 - NAV)) * Math.PI / 2) ** 1.4;
  g.cuelloPts = K0.cuello.map(([f, x]) => [x * H * ρ.cuello, f * H]);
  g.axila = K0.axila * H * ρ.pecho;

  // Pierna reescalada: [f, fuera, dentro] desde la línea media. El eje se abre un poco si el muslo engorda;
  // la cara interna nunca cruza su hueco; arriba, la cadera del tronco manda en el borde de fuera.
  g.filas = K0.pierna.map(([f, c, a, b]) => {
    const r = suave(clP, f), A = a * H * r, B = b * H * r;
    const eje = ejeDe(f, c, a, A);
    let fuera = eje + A;
    const dentro = smax(eje - B, tabla(HUECO[g.sexo], f) * H, 0.5 * u);
    if (f <= 0.5) fuera = g.troncoX(f) + (f < 0.5 ? -1.2 : 0.25) * u;
    return [f, fuera, dentro];
  });
  {
    const O = g.filas[1][1], Kr = g.filas[5][1];
    for (const r of g.filas.slice(2, 5)) { const t = (r[0] - 0.5) / (0.725 - 0.5); r[1] = clamp(r[1], lerp(O, Kr, t ** 1.7), O - 0.2 * u * t); }
  }
  const [, fu0, de0] = g.filas[0], rod = g.filas[5], tob = g.filas[13];
  g.piernaX = (fu0 + de0) / 2;
  g.musloSup = (g.filas[1][1] - g.filas[1][2]) / 2;
  g.rodilla = (rod[1] - rod[2]) / 2; g.rodillaX = (rod[1] + rod[2]) / 2;
  g.tobillo = (tob[1] - tob[2]) / 2; g.tobilloX = (tob[1] + tob[2]) / 2;
  g.jPierna = [g.piernaX, 0.468 * H];

  // Brazo reescalado: [t, arriba, abajo] con t en fracción del largo; codo a 1/5 y muñeca a 1/10 de la punta.
  const L = g.largoBrazo, tC = 1 - 0.2 * H / L, tW = 1 - 0.1 * H / L;
  const ρb = [(q) => suave([[0.42, ρ.biceps], [1, ρc]], q), (q) => suave([[0, ρc], [0.18, ρf], [1, ρm]], q), () => ρm];
  g.brazoFilas = K0.brazo.map(([tr, q, a, b]) => {
    const t = tr === 0 ? tC * q : tr === 1 ? lerp(tC, tW, q) : lerp(tW, 1, q), r = ρb[tr](q);
    return [t, a * H * r, b * H * r];
  });
  g.tCodo = tC; g.tMuneca = tW;
  g.codo = g.brazoFilas[3][1]; g.antebrazo = g.brazoFilas[4][1]; g.muneca = g.brazoFilas[6][1]; g.mano = g.brazoFilas[8][1];
  return g;
}

/* ───────────────────────────── trazado ───────────────────────────── */

// Catmull-Rom → Bézier cúbica: contornos suaves que pasan por cada punto anatómico.
export function curva(p, cerrada = true, tension = 1) {
  const n = p.length;
  if (n < 2) return "";
  const at = (i) => p[cerrada ? (i + n) % n : clamp(i, 0, n - 1)];
  const k = tension / 6;
  let d = `M${f1(p[0][0])},${f1(p[0][1])}`;
  for (let i = 0; i < (cerrada ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
    d += `C${f1(b[0] + (c[0] - a[0]) * k)},${f1(b[1] + (c[1] - a[1]) * k)} ${f1(c[0] - (e[0] - b[0]) * k)},${f1(c[1] - (e[1] - b[1]) * k)} ${f1(c[0])},${f1(c[1])}`;
  }
  return cerrada ? d + "Z" : d;
}
const esp = (pts) => pts.map(([x, y]) => [-x, y]);
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s];

// Un miembro a lo largo de un eje: perfil [t, lado A, lado B]; A es el lado de la normal (arriba / fuera).
function miembro(J, u, L, perfil) {
  const n = [u[1], -u[0]];
  const A = [], B = [], C = [];
  for (const [t, a, b, o = 0] of perfil) {
    const c = add(add(J, u, t * L), n, o);
    C.push(c); A.push(add(c, n, a)); B.push(add(c, n, -b));
  }
  const pts = [...A];
  if (perfil[perfil.length - 1][0] >= 0.999) pts.pop(); // la punta es un único punto
  return { pts: pts.concat(B.slice().reverse()), A, B, C, J, u, n, L };
}
const enMarco = (J, u, pts) => { const n = [u[1], -u[0]]; return pts.map(([a, t]) => add(add(J, n, a), u, t)); };

function partes(g) {
  const { H, u: s } = g, mujer = g.sexo === "mujer";
  const R = (1 - NAV) * H, centro = [0, NAV * H];
  const out = { prim: [], sec: [], torso: null, cabeza: null, brazo: null, pierna: null };

  // ── Cabeza (en alturas de cabeza): cráneo ancho arriba, pómulo, ángulo de la mandíbula y barbilla.
  // El contorno de arriba es el del pelo (una sola línea, con bultos leves); abajo, pómulo, mandíbula y barbilla.
  const hh = g.cabeza, kc = CANON[g.sexo].anchoCabeza;
  const pelo = mujer
    ? [[0, -0.03], [0.075, -0.024], [0.13, 0.012], [0.21, 0.022], [0.3, 0.055], [0.37, 0.12], [0.415, 0.22], [0.432, 0.34], [0.425, 0.45], [0.4, 0.55], [0.36, 0.6]]
    : [[0, -0.022], [0.1, -0.02], [0.2, -0.004], [0.28, 0.03], [0.34, 0.075], [0.38, 0.14], [0.4, 0.22], [0.405, 0.31], [0.392, 0.4], [0.375, 0.45]];
  const bultos = pelo.map(([x, yy], i) => { const n = Math.hypot(x, yy - 0.42) || 1, b = (mujer ? i === 6 : i === 3 || i === 6) ? 0.006 : 0; return [x + (x / n) * b, yy + ((yy - 0.42) / n) * b]; });
  const mandibula = [[0.35, 0.57], [0.325, 0.68], [0.29, 0.78], [0.2, 0.9], [0.1, 0.97], [0, 0.995]];
  const cab = [...bultos, ...mandibula].map(([x, yy]) => [x * hh * kc, yy * hh]);
  out.peloFuera = bultos;
  out.cabeza = [...cab, ...esp(cab).slice(1, -1).reverse()];
  out.hh = hh;
  // Medio ancho de la cabeza a una altura (por su lado de abajo, que es el que cubre el cuello).
  const lado = cab.filter(([x, yy]) => yy >= 0.42 * hh);
  const anchoCab = (yy) => tabla(lado.map(([x, y2]) => [y2, x]), yy);

  // ── Brazo: perfil canónico reescalado; delante, la raíz (escondida en el tronco), el hombro y el deltoides.
  const de = g.deltoide, mu = g.muneca, ma = g.mano, tW = g.tMuneca, Lb = g.largoBrazo;
  const raiz = -(de * 1.1) / Lb;
  // Deltoides: un bulto convexo que sobresale ~1,8 cm del tubo del brazo y vuelve a él hacia la mitad del bíceps.
  const [tb, tA, tB] = g.brazoFilas[1], tA0 = g.brazoFilas[0][1];
  const dl = (mujer ? 1.2 : 2.4) * s;
  const perfilBrazo = [[raiz, tA * 0.75, tB * 0.8], [0.0, tA + dl * 0.7, tB * 0.95], [0.04, tA + dl, tB], [0.09, tA + dl * 0.88, tB],
    [g.brazoFilas[0][0], Math.max(tA0, tA + dl * 0.5), g.brazoFilas[0][2]], ...g.brazoFilas.slice(1), [1, 0, 0]];
  // Pulgar: nace en la muñeca y se separa de la palma con una muesca (en fracciones de la mano, 1/10 de H).
  const pulgar = (b) => [[0.02, mu * 0.92], [0.16, ma * 1.12], [0.34, ma * 1.36], [0.5, ma * 1.5], [0.6, ma * 1.42], [0.56, ma * 1.2], [0.4, ma * 1.04], [0.24, ma * 0.86]]
    .map(([q, a]) => add(add(b.J, b.u, lerp(tW, 1, q) * b.L), b.n, a));
  const brazo = (ang, J = g.jBrazo) => {
    const u = [Math.cos(ang), -Math.sin(ang)];
    const b = miembro(J, u, Lb, perfilBrazo);
    b.pulgar = pulgar(b);
    return b;
  };
  // Brazo alzado, como en Leonardo: la punta del dedo corazón toca el círculo a la altura de la coronilla, donde el
  // círculo corta el lado de arriba del cuadrado. Pivota en el hombro (misma x); al alzarse, el hombro sube un poco.
  const xT = Math.sqrt(R * R - centro[1] ** 2), dxT = xT - g.jBrazo[0];
  const yJ = clamp(Math.sqrt(Math.max(0, Lb * Lb - dxT * dxT)), g.jBrazo[1] - 0.045 * H, g.jBrazo[1]);
  const jA2 = [g.jBrazo[0], yJ];
  const bH = brazo(0), bA = brazo(Math.atan2(yJ, dxT), jA2);

  // ── Pierna: filas reescaladas [f, fuera, dentro] → perfil en torno a un eje (A = fuera, B = dentro).
  const F0 = 0.468, F1 = 0.955;
  const perfilDesde = (f0) => g.filas.filter(([f]) => f >= f0).map(([f, fu, dn]) => {
    const c = (fu + dn) / 2;
    return [(f - f0) / (F1 - f0), fu - c, c - dn, c - g.piernaX];
  });
  // Pies como en Leonardo: uno de frente y escorzado (empeine y dedos, poca planta) y el otro de perfil, hacia
  // fuera, con el talón junto al otro tobillo. Forman un solo contorno con su pierna. Largo del pie 1/7 de H.
  const P7 = H / 7 / 25.4 * (mujer ? 0.93 : 1);   // unidad del pie: 1 = 1/25,4 del pie
  const to = g.tobillo;
  const pieFrente = [
    [to * 1.02 + 0.1 * P7, 1.2 * P7], [to + 0.8 * P7, 2.8 * P7], [to + 1.6 * P7, 4.5 * P7], [to + 2.0 * P7, 5.9 * P7], [to + 1.7 * P7, 6.9 * P7],
    [to + 0.6 * P7, 7.3 * P7], [-0.6 * P7, 7.42 * P7], [-to - 0.9 * P7, 7.3 * P7], [-to - 1.4 * P7, 6.6 * P7], [-to - 1.2 * P7, 5.0 * P7],
    [-to - 0.4 * P7, 3.2 * P7], [-to * 1.04, 1.6 * P7],
  ];
  const piePerfil = [
    [to * 1.02 + 0.2 * P7, 1.0 * P7], [to + 2.2 * P7, 2.3 * P7], [to + 6.5 * P7, 3.6 * P7], [to + 11 * P7, 4.8 * P7], [to + 14.6 * P7, 5.7 * P7],
    [to + 16.6 * P7, 6.25 * P7], [to + 17.2 * P7, 6.95 * P7], [to + 16.2 * P7, 7.4 * P7], [to + 11.5 * P7, 7.45 * P7], [to + 7 * P7, 7.1 * P7],
    [to + 2.5 * P7, 7.4 * P7], [-to * 0.4, 7.45 * P7], [-to * 1.2, 6.7 * P7], [-to * 1.32, 5.0 * P7], [-to * 1.12, 2.8 * P7],
  ];
  const conPie = (p, marco) => {
    const pie = enMarco(p.C[p.C.length - 1], p.u, marco);
    // Arriba, un vértice escondido en la cadera hace que el borde de fuera nazca casi vertical, sin pico.
    const apice = add(add(p.A[0], p.u, -0.028 * H), p.n, -2.5 * s);
    p.pts = [...p.A, ...pie, ...p.B.slice().reverse(), apice];
    // El pie suelto (para quitar la sombra bajo la planta) va un poco por dentro del contorno.
    const cerco = [p.A[p.A.length - 1], ...pie, p.B[p.B.length - 1]];
    const cx = cerco.reduce((a, q) => a + q[0], 0) / cerco.length, cy = cerco.reduce((a, q) => a + q[1], 0) / cerco.length;
    p.pie = cerco.map(([x, yy]) => [cx + (x - cx) * 0.9, cy + (yy - cy) * 0.9]);
    return p;
  };
  const Lp = (F1 - F0) * H;
  // Pierna de la derecha de la pantalla: de frente. Empeine y dedos cortos.
  const pJ = conPie(miembro(g.jPierna, [0, 1], Lp, perfilDesde(F0)), pieFrente);
  const finJ = pJ.C[pJ.C.length - 1];
  pJ.pieLineas = [
    enMarco(finJ, pJ.u, [[-to * 0.3, 1.4 * P7], [0.2 * P7, 3.2 * P7], [0.6 * P7, 4.8 * P7]]),
    ...[-to - 0.5, -to + 1.6, to - 0.6, to + 1.0].map((x) => enMarco(finJ, pJ.u, [[x * (x < 0 ? 1 : 1) + 0 * P7, 6.25 * P7], [x, 7.15 * P7]])),
  ];
  // Pierna de la izquierda (se dibuja reflejada): gira hacia fuera con su pie de perfil; la pantorrilla enseña
  // el gemelo de perfil, más abultado por detrás (hacia dentro), y la tibia queda más recta por fuera.
  const giro = { 6: [0.94, 1.06], 7: [0.86, 1.2], 8: [0.88, 1.16], 9: [0.92, 1.08], 10: [0.96, 1.03] };
  const perfilGiro = perfilDesde(F0).map((r, k) => {
    const [ka, kb] = giro[k] || [1, 1], [t, a, b, ox] = r;
    return [t, a * ka, b * kb, ox + (b * kb - b) * 0.55 - (a - a * ka) * 0.3];
  });
  const pJ2 = conPie(miembro(g.jPierna, [0, 1], Lp, perfilGiro), piePerfil);
  const finJ2 = pJ2.C[pJ2.C.length - 1];
  pJ2.pieLineas = [
    enMarco(finJ2, pJ2.u, [[to * 0.6, 1.2 * P7], [to + 3.5 * P7, 3.1 * P7], [to + 7.5 * P7, 4.3 * P7]]),
    enMarco(finJ2, pJ2.u, [[to + 13.6 * P7, 5.6 * P7], [to + 14.2 * P7, 6.7 * P7]]),
  ];
  // Pierna abierta: Leonardo baja la figura 1/14 al abrir las piernas; aquí gira y su pie, de perfil y hacia
  // fuera, se apoya en el círculo.
  const phi = 0.3, ua = [Math.sin(phi), Math.cos(phi)];
  // La pierna abierta pivota algo más abajo, en la cabeza del fémur.
  const jA = [g.piernaX, 0.49 * H], wA2 = [jA[0] - centro[0], jA[1] - centro[1]];
  const bq2 = wA2[0] * ua[0] + wA2[1] * ua[1], cq2 = wA2[0] ** 2 + wA2[1] ** 2 - R * R;
  const D2 = -bq2 + Math.sqrt(Math.max(0, bq2 * bq2 - cq2));
  const f1A = g.filas[1];
  const perfilA = [[0, f1A[1] - 0.3 * s - g.piernaX, g.piernaX - f1A[2], 0], ...perfilDesde(0.49).map(([t, a, b, ox]) => [0.04 + t * 0.96, a, b, ox])];
  const pA = miembro(jA, ua, Math.min((F1 - 0.49) * H, D2 - 7.0 * P7), perfilA);
  // El pie de perfil, girado para que la planta descanse sobre el círculo.
  const rot = (pts, an) => pts.map(([a, t]) => [a * Math.cos(an) - t * Math.sin(an), a * Math.sin(an) + t * Math.cos(an)]);
  conPie(pA, rot(piePerfil, -phi * 0.7));

  // ── Tronco (lado derecho de la pantalla; se refleja).
  const y = (f) => f * H, sh = g.hombro, yB = g.yBrazo;
  // Cuello: recto y casi vertical; arriba se mete bajo la oreja, siempre dentro de la cabeza.
  const xMand = anchoCab(0.72 * hh);
  const cue = g.cuelloPts.map(([x, yy], i) => [yy < hh * 0.75 ? Math.min(x, anchoCab(yy) * 0.72) - (i ? 0 : 0.5 * s) : yy < hh ? Math.min(x, xMand * 0.98, anchoCab(yy) * 0.97) : x, yy]);
  const [xN, yN] = cue[cue.length - 1];
  // Trapecio: baja del cuello al hombro en un cuarto de elipse cóncavo (vertical arriba, horizontal al llegar).
  // Termina justo en lo alto del deltoides, donde sigue el borde del brazo: una sola línea, sin escalón.
  const [xE, yE] = bH.A[2];
  const trap = [0.3, 0.62, 0.95, 1.27].map((th) => [xN + (xE - xN) * (1 - Math.cos(th)), yN + (yE - yN) * Math.sin(th)]);
  trap.push([xE, yE]);
  out.trapecio = [[xN, yN], ...trap];
  // Axila: en vez de esquina, un arco de ~5 cm que baja del borde inferior del brazo al costado, que nace 2,5 cm
  // más adentro y se abomba un poco (el dorsal) hasta la línea del pecho.
  const bajo = bH.B.map(([x, yy]) => [x, yy]).sort((a, b) => a[0] - b[0]);
  // El costado sube desde la cintura siempre hacia fuera o vertical (su punto alto, nunca más adentro que el pecho)
  // y en la axila gira hacia el borde inferior del brazo con una curva cóncava de ~3,5 cm, sin muesca ni gancho.
  const ra = 3.5 * s, filasT0 = CANON[g.sexo].tronco.map(([f]) => [g.troncoX(f), y(f)]);
  const xs0 = Math.max(g.axila, filasT0[0][0]) + 0.3 * s, yb0 = tabla(bajo, xs0 + ra) - 0.25 * s;
  const filasT = filasT0.filter(([, yy]) => yy > yb0 + ra + 1.5 * s);
  const xs = Math.max(xs0, filasT[0][0] + 0.2 * s);
  const arco = [-Math.PI / 2, -Math.PI / 2 - 0.5, -Math.PI / 2 - 1.05, Math.PI].map((th) => [xs + ra + ra * Math.cos(th), yb0 + ra + ra * Math.sin(th)]);
  const lados = [...arco, ...filasT];
  out.axila = { x: xs, y: yb0, r: ra };
  const fl = g.filas, piernaFuera = (f) => tabla(fl.map(([ff, fu]) => [ff, fu]), f);
  const tor = [
    ...cue, ...trap, [xE + de * 0.8, yE + de * 0.45], [Math.max(xs + ra + 1.5 * s, xE + de * 1.3), yb0 - de * 0.4], ...lados,
    [Math.min(g.troncoX(0.5) * 0.96, piernaFuera(0.528) - 1.2 * s), y(0.528)], [g.piernaX * 0.5, y(0.524)], [0, y(0.506)],
  ];
  const iAx = cue.length + trap.length + 2;
  out.torsoDer = tor;
  out.torsoLado = tor.slice(iAx, -3);   // de la axila a la cadera
  // Orden: derecha de arriba abajo, entrepierna, izquierda de abajo arriba.
  out.torso = [...tor, ...esp(tor).slice(0, -1).reverse()];

  out.brazoH = bH; out.brazoA = bA; out.piernaJ = pJ; out.piernaJ2 = pJ2; out.piernaA = pA;
  out.R = R; out.centro = centro;
  return out;
}

/* ───────────────────────────── dibujo ───────────────────────────── */

const C = {
  papel: "#f2e8d5", papelBorde: "#dccaa6", tinta: "#3a2219", rotulo: "#7a4634",
  sanguina: "#a8452f", trazo: "#8a3523", oscuro: "#6e2818", oro: "#b48a3c", oroClaro: "#e3c98e", patina: "#4d8670", grafito: "#6f665c",
  carne: "#f5e9d5",
};
const SERIF = "Cinzel, 'Trajan Pro', 'Cormorant SC', Georgia, serif";
const SANS = "'Alegreya Sans', 'Gill Sans', 'Segoe UI', system-ui, sans-serif";
let contador = 0;

export function svg(geo, { elegida = null, valores = null, anterior = null, info = false, id } = {}) {
  const uid = id || `vt${++contador}`;
  const H = geo.H, top = CY - NAV * H * K;
  const P = ([x, y]) => [CX + x * K, top + y * K];
  const PP = (pts) => pts.map(P);
  const pa = partes(geo);
  const mir = (pts) => PP(esp(pts)), der = (pts) => PP(pts);
  const ac = [];   // acumulador de SVG
  const luz = [0.72, 0.69];

  // Conjuntos de siluetas en pantalla.
  const prim = [], sec = [];
  const meter = (lista, pts, extra = {}) => { lista.push({ d: curva(pts, true, extra.tension ?? 1), pts, ...extra }); };
  const conMiembro = (lista, mbr, lado, conPie) => {
    const f = lado > 0 ? der : mir;
    const pts = f(mbr.pts);
    meter(lista, pts, { mbr, lado });
    if (mbr.pulgar) meter(lista, f(mbr.pulgar));
    if (conPie && mbr.pie) meter(lista, f(mbr.pie), { tension: 0.55, pie: true });
  };
  for (const l of [1, -1]) { conMiembro(sec, pa.brazoA, l); conMiembro(sec, pa.piernaA, l, true); }
  for (const l of [1, -1]) { conMiembro(prim, l > 0 ? pa.piernaJ : pa.piernaJ2, l, true); conMiembro(prim, pa.brazoH, l); }
  meter(prim, PP(pa.torso), { torso: true });
  meter(prim, PP(pa.cabeza), { cabeza: true });

  /* defs */
  ac.push(`<defs>
<radialGradient id="${uid}pa" cx="48%" cy="44%" r="70%"><stop offset="0" stop-color="#f7efe0"/><stop offset=".62" stop-color="${C.papel}"/><stop offset="1" stop-color="${C.papelBorde}"/></radialGradient>
<radialGradient id="${uid}mancha" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#c9a873" stop-opacity=".16"/><stop offset="1" stop-color="#c9a873" stop-opacity="0"/></radialGradient>
<linearGradient id="${uid}oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7d5c22"/><stop offset=".28" stop-color="${C.oroClaro}"/><stop offset=".5" stop-color="#a97c2e"/><stop offset=".74" stop-color="#ecd7a4"/><stop offset="1" stop-color="#7d5c22"/></linearGradient>
<pattern id="${uid}h" patternUnits="userSpaceOnUse" width="2" height="2" patternTransform="rotate(-42)"><line x1="0" y1="0" x2="0" y2="2" stroke="${C.sanguina}" stroke-width=".5"/></pattern>
<pattern id="${uid}h2" patternUnits="userSpaceOnUse" width="2.8" height="2.8" patternTransform="rotate(28)"><line x1="0" y1="0" x2="0" y2="2.8" stroke="${C.trazo}" stroke-width=".45"/></pattern>
<clipPath id="${uid}cp">${prim.map((p) => `<path d="${p.d}"/>`).join("")}</clipPath>
<clipPath id="${uid}cs">${sec.map((p) => `<path d="${p.d}"/>`).join("")}</clipPath>
<linearGradient id="${uid}gk" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(top + 0.7 * H * K)}" x2="0" y2="${f1(top + 0.74 * H * K)}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><linearGradient id="${uid}gk2" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(top + 0.7 * H * K)}" x2="0" y2="${f1(top + 0.74 * H * K)}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${uid}cm" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="url(#${uid}gk)"/></mask><mask id="${uid}cc" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="url(#${uid}gk2)"/></mask>
<clipPath id="${uid}ct"><path d="${prim.find((p) => p.torso).d}"/></clipPath>`);

  // Degradados de modelado: uno por miembro, cruzando su eje del lado iluminado al de sombra.
  const grads = [];
  const gradMiembro = (p, fuerza = 1, iFijo) => {
    const m = p.mbr, i = iFijo ?? Math.floor(m.C.length * 0.45);
    const f = p.lado > 0 ? (q) => P(q) : (q) => P([-q[0], q[1]]);
    let a = f(m.A[i]), b = f(m.B[i]);
    const nx = b[0] - a[0], ny = b[1] - a[1];
    if (nx * luz[0] + ny * luz[1] < 0) [a, b] = [b, a]; // b = sombra
    const gid = `${uid}g${grads.length}`;
    grads.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"><stop offset="0" stop-color="${C.sanguina}" stop-opacity="${0.1 * fuerza}"/><stop offset=".35" stop-color="${C.sanguina}" stop-opacity="0"/><stop offset=".68" stop-color="${C.sanguina}" stop-opacity="${0.1 * fuerza}"/><stop offset=".9" stop-color="${C.sanguina}" stop-opacity="${0.32 * fuerza}"/><stop offset="1" stop-color="${C.sanguina}" stop-opacity="${0.2 * fuerza}"/></linearGradient>`);
    return gid;
  };
  // Franja de rayado en el lado de sombra de un miembro.
  const franja = (p, desde = 0.06, hasta = 0.93, ancho = 0.38) => {
    const m = p.mbr, f = p.lado > 0 ? (q) => P(q) : (q) => P([-q[0], q[1]]);
    const i = Math.floor(m.C.length * 0.45);
    const a = f(m.A[i]), b = f(m.B[i]);
    const sombraEsB = (b[0] - a[0]) * luz[0] + (b[1] - a[1]) * luz[1] > 0;
    const borde = [], dentro = [];
    m.C.forEach((c, k) => {
      const t = k / (m.C.length - 1);
      if (t < desde || t > hasta) return;
      const e = sombraEsB ? m.B[k] : m.A[k];
      borde.push(f(e)); dentro.push(f(lerp2(e, c, ancho)));
    });
    return borde.length > 2 ? curva([...borde, ...dentro.reverse()]) : "";
  };
  const lerp2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

  const capasPrim = [], capasBrazos = [], capasSec = [];
  for (const p of prim) if (p.mbr) {
    const dest = p.mbr === pa.brazoH ? capasBrazos : capasPrim;
    if (p.mbr === pa.piernaJ || p.mbr === pa.piernaJ2) {
      // Dos degradados: muslo y pantorrilla, cada uno con su eje.
      dest.push(`<path d="${p.d}" fill="url(#${gradMiembro(p, 1, 3)})" mask="url(#${uid}cm)"/><path d="${p.d}" fill="url(#${gradMiembro(p, 1, 8)})" mask="url(#${uid}cc)"/>`);
    } else dest.push(`<path d="${p.d}" fill="url(#${gradMiembro(p)})"/>`);
    const espejo = p.mbr === pa.piernaJ2;  // la pierna espejada lleva su franja más leve
    const fr = franja(p, p.mbr === pa.brazoH ? 0.12 : 0.06, 0.93, espejo ? 0.25 : 0.38); if (fr) dest.push(`<path d="${fr}" fill="url(#${uid}h)" opacity="${espejo ? 0.35 : 0.75}"/>`);
  }
  for (const p of sec) if (p.mbr) {
    capasSec.push(`<path d="${p.d}" fill="url(#${gradMiembro(p, 0.45)})"/>`);
    const fr = franja(p, 0.06, 0.93, 0.3); if (fr) capasSec.push(`<path d="${fr}" fill="url(#${uid}h)" opacity=".35"/>`);
  }

  // Tronco: luz desde arriba a la izquierda, sombra propia a la derecha, reflejo en el borde.
  const tAncho = Math.max(geo.hombro, geo.gluteo, geo.cintura) * K;
  grads.push(`<linearGradient id="${uid}gt" gradientUnits="userSpaceOnUse" x1="${f1(CX - tAncho)}" y1="0" x2="${f1(CX + tAncho)}" y2="0"><stop offset="0" stop-color="${C.sanguina}" stop-opacity=".2"/><stop offset=".14" stop-color="${C.sanguina}" stop-opacity=".05"/><stop offset=".42" stop-color="${C.sanguina}" stop-opacity="0"/><stop offset=".66" stop-color="${C.sanguina}" stop-opacity=".1"/><stop offset=".88" stop-color="${C.sanguina}" stop-opacity=".42"/><stop offset="1" stop-color="${C.sanguina}" stop-opacity=".3"/></linearGradient>
<radialGradient id="${uid}som" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${C.sanguina}" stop-opacity=".34"/><stop offset="1" stop-color="${C.sanguina}" stop-opacity="0"/></radialGradient>
<radialGradient id="${uid}cab" cx="36%" cy="38%" r="70%"><stop offset="0" stop-color="${C.sanguina}" stop-opacity="0"/><stop offset=".6" stop-color="${C.sanguina}" stop-opacity=".1"/><stop offset="1" stop-color="${C.sanguina}" stop-opacity=".42"/></radialGradient>`);
  ac.push(grads.join("") + "</defs>");

  /* lámina: moldura de tres piezas a inglete, paspartú y papel con grano */
  const M = [2.6, 3.6, 8.4, 9.2, 12.6];   // exterior oscuro · filete · cuerpo dorado · filete interior · paspartú
  const tramo = (i0, i1, lado) => {
    const W = VW, Hh = VH;
    const q = { t: [[i0, i0], [W - i0, i0], [W - i1, i1], [i1, i1]], b: [[i0, Hh - i0], [W - i0, Hh - i0], [W - i1, Hh - i1], [i1, Hh - i1]],
      l: [[i0, i0], [i1, i1], [i1, Hh - i1], [i0, Hh - i0]], r: [[W - i0, i0], [W - i1, i1], [W - i1, Hh - i1], [W - i0, Hh - i0]] }[lado];
    return q.map((p) => p.join(",")).join(" ");
  };
  const cuerpo = (lado) => {
    const [x1, y1, x2, y2] = { t: [0, M[1], 0, M[2]], b: [0, VH - M[1], 0, VH - M[2]], l: [M[1], 0, M[2], 0], r: [VW - M[1], 0, VW - M[2], 0] }[lado];
    return `<linearGradient id="${uid}mo${lado}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${lado === "t" || lado === "l" ? "#f0dca6" : "#9c7430"}"/><stop offset=".45" stop-color="#c9a45c"/><stop offset=".8" stop-color="#8a6524"/><stop offset="1" stop-color="#5e4217"/></linearGradient><polygon points="${tramo(M[1], M[2], lado)}" fill="url(#${uid}mo${lado})"/>`;
  };
  ac.push(`<filter id="${uid}grano" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="7"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .24  0 0 0 0 .14  0 0 0 .09 0"/></filter>
<filter id="${uid}moho" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .36  0 0 0 0 .16  0 0 0 2.4 -1.25"/></filter>
<rect x="0" y="0" width="${VW}" height="${VH}" fill="#170a10"/>
${["t", "b", "l", "r"].map(cuerpo).join("")}
<rect x="${M[1] - 0.5}" y="${M[1] - 0.5}" width="${VW - 2 * M[1] + 1}" height="${VH - 2 * M[1] + 1}" fill="none" stroke="#f2dfa8" stroke-width=".9"/>
<g stroke="#4a3312" stroke-width=".45" opacity=".8"><line x1="${M[1]}" y1="${M[1]}" x2="${M[2]}" y2="${M[2]}"/><line x1="${VW - M[1]}" y1="${M[1]}" x2="${VW - M[2]}" y2="${M[2]}"/><line x1="${M[1]}" y1="${VH - M[1]}" x2="${M[2]}" y2="${VH - M[2]}"/><line x1="${VW - M[1]}" y1="${VH - M[1]}" x2="${VW - M[2]}" y2="${VH - M[2]}"/></g>
<rect x="${M[2]}" y="${M[2]}" width="${VW - 2 * M[2]}" height="${VH - 2 * M[2]}" fill="#5a3f14"/>
<rect x="${M[3]}" y="${M[3]}" width="${VW - 2 * M[3]}" height="${VH - 2 * M[3]}" fill="#efe4cc"/>
<rect x="${M[3] + 0.3}" y="${M[3] + 0.3}" width="${VW - 2 * M[3] - 0.6}" height="${VH - 2 * M[3] - 0.6}" fill="none" stroke="#fff8e6" stroke-width=".5" opacity=".8"/>
<rect x="${M[4]}" y="${M[4]}" width="${VW - 2 * M[4]}" height="${VH - 2 * M[4]}" fill="url(#${uid}pa)"/>
<rect x="${M[4]}" y="${M[4]}" width="${VW - 2 * M[4]}" height="${VH - 2 * M[4]}" fill="#000" filter="url(#${uid}moho)" opacity=".06"/>
<rect x="${M[4]}" y="${M[4]}" width="${VW - 2 * M[4]}" height="${VH - 2 * M[4]}" fill="#000" filter="url(#${uid}grano)"/>
<rect x="${M[4] - 0.4}" y="${M[4] - 0.4}" width="${VW - 2 * M[4] + 0.8}" height="${VH - 2 * M[4] + 0.8}" fill="none" stroke="#b9a37a" stroke-width=".8"/>
<ellipse cx="62" cy="370" rx="64" ry="40" fill="url(#${uid}mancha)"/><ellipse cx="352" cy="72" rx="56" ry="36" fill="url(#${uid}mancha)"/>`);

  /* cabecera: título y una línea de escritura especular, como en los cuadernos de Leonardo */
  ac.push(`<g font-family="${SERIF}" text-anchor="middle">
<text x="${CX}" y="30" font-size="12" letter-spacing="2.2" fill="${C.trazo}">HOMO <tspan dy="-3.2">·</tspan><tspan dy="3.2"> AD </tspan><tspan dy="-3.2">·</tspan><tspan dy="3.2"> CIRCVLVM</tspan></text>
<text x="${CX}" y="42" font-family="${SANS}" font-style="italic" font-size="9.5" fill="${C.rotulo}" letter-spacing=".3">tu cuerpo, a la medida de Vitruvio</text>
<line x1="${CX - 46}" y1="48" x2="${CX + 46}" y2="48" stroke="${C.oro}" stroke-width=".6"/><circle cx="${CX}" cy="48" r="1.3" fill="${C.oro}"/>
</g>
<g data-info="1" class="info" role="button" tabindex="0" aria-expanded="${info}" aria-label="Quién fue Vitruvio y quién dibujó esta lámina">
<rect x="${CX + 68}" y="19" width="40" height="38" fill="transparent"/>
<circle cx="${CX + 88}" cy="38" r="7" fill="${info ? C.oro : "none"}" fill-opacity="${info ? ".22" : "0"}" stroke="${C.oro}" stroke-width=".9"/>
<text x="${CX + 88}" y="42.2" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-weight="bold" font-size="11" fill="${C.trazo}">i</text>
</g>
<text transform="translate(${VW - 18} 24) scale(-1 1)" font-family="${SANS}" font-style="italic" font-size="7" fill="${C.trazo}" opacity=".4">item corporis centrum medium</text>
<text transform="translate(${VW - 18} 32) scale(-1 1)" font-family="${SANS}" font-style="italic" font-size="7" fill="${C.trazo}" opacity=".4">naturaliter est umbilicus</text>`);

  /* geometría de Vitruvio: compás y regla */
  const sq = { x0: CX - (H / 2) * K, x1: CX + (H / 2) * K, y0: top, y1: top + H * K };
  const cc = P(pa.centro), Rr = pa.R * K;
  const geom = [];
  geom.push(`<rect x="${f1(sq.x0)}" y="${f1(sq.y0)}" width="${f1(H * K)}" height="${f1(H * K)}" fill="none" stroke="${C.trazo}" stroke-width=".75" opacity=".78"/>`);
  geom.push(`<circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(Rr)}" fill="none" stroke="${C.trazo}" stroke-width=".75" opacity=".78"/>`);
  geom.push(`<circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(Rr + 1.6)}" fill="none" stroke="${C.trazo}" stroke-width=".3" opacity=".35"/>`);
  // Ocho cabezas: marcas y números romanos sobre el lado izquierdo del cuadrado; líneas finas a través.
  const rom = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
  for (let i = 0; i <= 8; i++) {
    const yy = sq.y0 + (i * H * K) / 8;
    if (i > 0 && i < 8) geom.push(`<line x1="${f1(sq.x0)}" y1="${f1(yy)}" x2="${f1(sq.x1)}" y2="${f1(yy)}" stroke="${C.trazo}" stroke-width=".3" stroke-dasharray=".6 2.2" opacity=".5"/>`);
    geom.push(`<line x1="${f1(sq.x0 - 4)}" y1="${f1(yy)}" x2="${f1(sq.x0)}" y2="${f1(yy)}" stroke="${C.trazo}" stroke-width=".6" opacity=".8"/>`);
    if (i < 8) geom.push(`<text x="${f1(sq.x0 - 2.5)}" y="${f1(yy + (H * K) / 16 + 2)}" font-family="${SERIF}" font-size="6" text-anchor="end" fill="${C.trazo}" opacity=".7">${rom[i]}</text>`);
  }
  // Ingle (mitad) y ombligo (centro): pequeñas leyendas de taller.
  const yIngle = sq.y0 + H * K / 2;
  geom.push(`<line x1="${f1(sq.x1 - 10)}" y1="${f1(yIngle)}" x2="${f1(sq.x1 + 4)}" y2="${f1(yIngle)}" stroke="${C.trazo}" stroke-width=".6"/><text x="${f1(sq.x1 - 2)}" y="${f1(yIngle - 2)}" font-family="${SANS}" font-style="italic" font-size="7" text-anchor="end" fill="${C.trazo}" opacity=".75">½ · ingle</text>`);
  geom.push(`<g stroke="${C.trazo}" stroke-width=".5"><line x1="${f1(cc[0] - 4)}" y1="${f1(cc[1])}" x2="${f1(cc[0] + 4)}" y2="${f1(cc[1])}"/><line x1="${f1(cc[0])}" y1="${f1(cc[1] - 4)}" x2="${f1(cc[0])}" y2="${f1(cc[1] + 4)}"/></g>`);
  // Arcos de compás donde las manos alzadas tocan el círculo.
  const tipA = P(add(pa.brazoA.J, pa.brazoA.u, pa.brazoA.L));
  const angTip = Math.atan2(tipA[1] - cc[1], tipA[0] - cc[0]);
  for (const sg of [1, -1]) {
    const a0 = sg > 0 ? angTip : Math.PI - angTip, r2 = Rr + 5;
    const p0 = [cc[0] + r2 * Math.cos(a0 - 0.06), cc[1] + r2 * Math.sin(a0 - 0.06)], p1 = [cc[0] + r2 * Math.cos(a0 + 0.06), cc[1] + r2 * Math.sin(a0 + 0.06)];
    geom.push(`<path d="M${f1(p0[0])},${f1(p0[1])}A${f1(r2)},${f1(r2)} 0 0 1 ${f1(p1[0])},${f1(p1[1])}" fill="none" stroke="${C.trazo}" stroke-width=".4" opacity=".6"/>`);
  }
  // Regla: la altura en centímetros, que es también la envergadura.
  const yR = sq.y1 + 10;
  geom.push(`<line x1="${f1(sq.x0)}" y1="${f1(yR)}" x2="${f1(sq.x1)}" y2="${f1(yR)}" stroke="${C.trazo}" stroke-width=".6"/>`);
  for (let cm = 0; cm <= H; cm += 5) {
    const xx = sq.x0 + cm * K, alto = cm % 50 === 0 ? 4.5 : cm % 10 === 0 ? 2.8 : 1.4;
    geom.push(`<line x1="${f1(xx)}" y1="${f1(yR)}" x2="${f1(xx)}" y2="${f1(yR - alto)}" stroke="${C.trazo}" stroke-width=".45"/>`);
    if (cm % 50 === 0 && H - cm > 12) geom.push(`<text x="${f1(xx)}" y="${f1(yR + 8)}" font-family="${SANS}" font-size="7" text-anchor="middle" fill="${C.trazo}">${cm}</text>`);
  }
  for (let cm = 0; cm < H; cm += 10) if ((cm / 10) % 2 === 0) geom.push(`<rect x="${f1(sq.x0 + cm * K)}" y="${f1(yR - 1.2)}" width="${f1(Math.min(10, H - cm) * K)}" height="1.2" fill="${C.trazo}" opacity=".55"/>`);
  geom.push(`<line x1="${f1(sq.x1)}" y1="${f1(yR)}" x2="${f1(sq.x1)}" y2="${f1(yR - 5)}" stroke="${C.trazo}" stroke-width=".6"/><text x="${f1(sq.x1)}" y="${f1(yR + 7)}" font-family="${SANS}" font-size="7" font-weight="700" text-anchor="middle" fill="${C.trazo}">${fmt(H)}</text>`);
  geom.push(`<text x="${CX}" y="${f1(yR + 18)}" font-family="${SERIF}" font-size="9" letter-spacing="1" text-anchor="middle" fill="${C.rotulo}">ALTVRA ${fmt(H)} CM · ENVERGADVRA ${fmt(H)} CM</text>`);
  ac.push(`<g class="geometria">${geom.join("")}</g>`);

  /* figura: pose secundaria (detrás, más tenue) y principal */
  const lapiz = (lista, ancho, color, op) => `<g fill="none" stroke="${color}" stroke-width="${ancho}" stroke-linejoin="round" opacity="${op}">${lista.map((p) => `<path d="${p.d}"/>`).join("")}</g>`;
  const relleno = (lista, color) => `<g fill="${color}">${lista.map((p) => `<path d="${p.d}"/>`).join("")}</g>`;
  // Contorno a sanguina dibujado con máscaras: sólo la silueta exterior, sin las costuras entre piezas.
  //  · línea fina (0,6) con huecos irregulares, que no cierra del lado de la luz;
  //  · acento de sombra (hasta ~1,8): la silueta desplazada hacia abajo a la derecha menos la silueta.
  const contorno = (lista, idm, op, fino = 1.25, sombra = [1.5, 1.2], tapaSombra = "") => `<mask id="${uid}${idm}f" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><g fill="none" stroke="#fff" stroke-width="${fino}" >${lista.filter((p) => !p.cabeza).map((p, i) => `<path d="${p.d}" stroke-dashoffset="${i * 37}"/>`).join("")}</g><g fill="none" stroke="#fff" stroke-width="${fino}">${lista.filter((p) => p.cabeza).map((p) => `<path d="${p.d}"/>`).join("")}</g>${relleno(lista, "#000")}</mask>
<mask id="${uid}${idm}s" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><g transform="translate(${sombra[0]} ${sombra[1]})">${relleno(lista, "#fff")}</g>${relleno(lista, "#000")}${tapaSombra}</mask>
<rect width="${VW}" height="${VH}" fill="${C.trazo}" mask="url(#${uid}${idm}f)" opacity="${op}"/><rect width="${VW}" height="${VH}" fill="${C.trazo}" mask="url(#${uid}${idm}s)" opacity="${op * 0.92}"/>`;
  // La pose secundaria queda detrás: la principal la tapa (máscara), sin necesidad de relleno opaco.
  ac.push(`<mask id="${uid}ms" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/>${relleno(prim, "#000")}</mask>`);
  ac.push(`<g class="pose-secundaria" mask="url(#${uid}ms)">${relleno(sec, C.carne).replace("<g ", '<g opacity=".1" ')}<g clip-path="url(#${uid}cs)">${capasSec.join("")}</g>${contorno(sec, "cs2", 0.5, 1.1, [0.55, 0.45])}</g>`);

  ac.push(`<g class="pose-principal">${relleno(prim, C.carne).replace("<g ", '<g opacity=".14" ')}`);
  // Tronco y cabeza: modelado.
  const T = prim.find((p) => p.torso), Hd = prim.find((p) => p.cabeza);
  const yF0 = top + 0.475 * H * K, yF1 = top + 0.6 * H * K;
  // Los miembros no se modelan dentro del tronco (con el relleno casi transparente se verían sus raíces);
  // en la pelvis el tronco cede a las piernas en un fundido.
  ac.push(`<mask id="${uid}mm" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><linearGradient id="${uid}fi" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(yF0)}" x2="0" y2="${f1(yF1)}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><rect width="${VW}" height="${VH}" fill="url(#${uid}fi)"/></mask>`);
  // Brazos: su modelado se ve fuera del tronco y, sobre el hombro, más allá del pecho (fundido de 2 u).
  const xp = geo.pecho * 0.85 * K, FX = 8;
  ac.push(`<mask id="${uid}mx" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><linearGradient id="${uid}fx" gradientUnits="userSpaceOnUse" x1="${f1(CX - xp - FX)}" y1="0" x2="${f1(CX + xp + FX)}" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="${(FX / (2 * xp + 2 * FX)).toFixed(3)}" stop-color="#000"/><stop offset="${(1 - FX / (2 * xp + 2 * FX)).toFixed(3)}" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><rect width="${VW}" height="${VH}" fill="#fff"/><path d="${T.d}" fill="#000"/><rect x="0" y="0" width="${f1(CX - xp - FX)}" height="${VH}" fill="#fff"/><rect x="${f1(CX + xp + FX)}" y="0" width="${VW}" height="${VH}" fill="#fff"/><rect x="${f1(CX - xp - FX)}" y="0" width="${f1(2 * xp + 2 * FX)}" height="${f1(top + (geo.yBrazo + geo.deltoide * 1.4) * K)}" fill="url(#${uid}fx)"/><path d="${T.d}" fill="#000" clip-path="url(#${uid}cz)"/></mask><clipPath id="${uid}cz"><rect x="0" y="${f1(top + (geo.yBrazo + geo.deltoide * 1.4) * K)}" width="${VW}" height="${VH}"/></clipPath>`);
  ac.push(`<g clip-path="url(#${uid}cp)"><g mask="url(#${uid}mm)">${capasPrim.join("")}</g><g mask="url(#${uid}mx)">${capasBrazos.join("")}</g>`);
  ac.push(`<mask id="${uid}mt" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><linearGradient id="${uid}fm" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(top + 0.44 * H * K)}" x2="0" y2="${f1(top + 0.505 * H * K)}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><rect width="${VW}" height="${VH}" fill="url(#${uid}fm)"/></mask>`);
  // Sobre los hombros el modelado del tronco se desvanece hacia el brazo: sin «hombreras».
  const yAxS = top + (geo.yBrazo + geo.deltoide * 1.1) * K;
  ac.push(`<mask id="${uid}mh" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><linearGradient id="${uid}fv" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(yAxS - 8)}" x2="0" y2="${f1(yAxS + 4)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><rect y="${f1(yAxS - 8)}" width="${VW}" height="${VH}" fill="url(#${uid}fv)"/></mask>`);
  ac.push(`<g mask="url(#${uid}mh)"><path d="${T.d}" fill="url(#${uid}gt)" mask="url(#${uid}mt)"/></g>`);
  {
    // Rayado de sombra propia en el costado derecho del tronco, de la axila a la cadera.
    const td = pa.torsoLado, borde = td.map(P), dentro = td.map(([x, yy]) => P([x * 0.74, yy])).reverse();
    const xa = geo.cintura * 0.7 * K, xb = geo.pecho * 1.0 * K;
    ac.push(`<mask id="${uid}mf" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><linearGradient id="${uid}gf" gradientUnits="userSpaceOnUse" x1="${f1(CX + xa)}" y1="0" x2="${f1(CX + xb)}" y2="0"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><linearGradient id="${uid}gf2" gradientUnits="userSpaceOnUse" x1="${f1(CX - xa)}" y1="0" x2="${f1(CX - xb)}" y2="0"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><rect x="${CX}" width="${VW}" height="${VH}" fill="url(#${uid}gf)"/><rect x="0" width="${CX}" height="${VH}" fill="url(#${uid}gf2)"/></mask>`);
    ac.push(`<g mask="url(#${uid}mf)"><path d="${curva([...borde, ...dentro])}" fill="url(#${uid}h)" opacity=".7" mask="url(#${uid}mt)"/>`);
    const ti = pa.torsoLado.map(([x, yy]) => [-x, yy]), bi = ti.map(P), di = ti.map(([x, yy]) => P([x * 0.86, yy])).reverse();
    ac.push(`<path d="${curva([...bi, ...di])}" fill="url(#${uid}h)" opacity=".22" mask="url(#${uid}mt)"/></g>`);
  }
  ac.push(anatomia(geo, pa, P, uid));
  ac.push(`<path d="${Hd.d}" fill="url(#${uid}cab)"/>`);
  ac.push(`</g>`);
  // El acento de sombra de la cabeza sólo en su 60 % de abajo: la sien no se parte.
  // Cabeza y cuello: fuera del acento general; llevan uno propio, fino, que nace a media cabeza.
  const hhK = pa.hh * K, wT = geo.hombro * 0.6 * K, hT = 0.165 * H * K + 4;
  const tapa = `<rect x="${f1(CX - wT)}" y="${f1(top - 4)}" width="${f1(2 * wT)}" height="${f1(hT)}" fill="#000"/>`;
  const xg = (2.0 * geo.u) * K + 1.8, yg0 = top + 0.5 * H * K, yg1 = top + H * K;
  const entrePiernas = `<rect x="${f1(CX - xg)}" y="${f1(yg0)}" width="${f1(2 * xg)}" height="${f1(yg1 - yg0)}" fill="#000"/>`;
  const sinPlanta = `<g transform="translate(.75 .6)">${relleno(prim.filter((p) => p.pie), "#000")}</g>`;
  ac.push(contorno(prim, "cp2", 1, 1.25, [0.75, 0.6], tapa + sinPlanta + entrePiernas));
  ac.push(`<mask id="${uid}ha" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><linearGradient id="${uid}hg" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(top + 0.4 * hhK)}" x2="0" y2="${f1(top + 0.7 * hhK)}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><g transform="translate(.6 .5)">${relleno(prim, "#fff")}</g>${relleno(prim, "#000")}<rect width="${VW}" height="${VH}" fill="#000" mask="url(#${uid}hz)"/></mask><mask id="${uid}hz" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/><rect x="${f1(CX - wT)}" y="${f1(top - 4)}" width="${f1(2 * wT)}" height="${f1(hT)}" fill="url(#${uid}hg)"/></mask>`);
  ac.push(`<rect width="${VW}" height="${VH}" fill="${C.trazo}" mask="url(#${uid}ha)" opacity=".7"/>`);
  ac.push(cabeza(geo, pa, P, uid));
  ac.push(`</g>`);

  /* estado anterior: contorno de la silueta de antes, a trazos en verde pátina */
  if (anterior && anterior.H) {
    const pb = partes(anterior), topA = CY - NAV * anterior.H * K;
    const PA = ([x, y]) => [CX + x * K, topA + y * K];
    const todo = [];
    for (const l of [1, -1]) {
      const f = l > 0 ? (pts) => pts.map(PA) : (pts) => esp(pts).map(PA);
      const pn = l > 0 ? pb.piernaJ : pb.piernaJ2;
      todo.push(curva(f(pn.pts)), curva(f(pb.brazoH.pts)), curva(f(pn.pie)), curva(f(pb.brazoH.pulgar)));
    }
    todo.push(curva(pb.torso.map(PA)), curva(pb.cabeza.map(PA)));
    const ant = [], cambia = (...zs) => zs.some((z) => Math.abs(anterior.m[z] - geo.m[z]) >= 0.5);
    for (const l of [1, -1]) {
      const f = l > 0 ? (pts) => pts.map(PA) : (pts) => esp(pts).map(PA);
      if (cambia("cuadriceps", "gemelo", "gluteo")) ant.push(curva(f((l > 0 ? pb.piernaJ : pb.piernaJ2).pts)));
      if (cambia("biceps")) ant.push(curva(f(pb.brazoH.pts)));
    }
    if (cambia("cuello", "pecho", "cintura", "cadera", "gluteo", "biceps")) ant.push(curva(pb.torso.map(PA)));
    ac.push(`<mask id="${uid}ma" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><g fill="none" stroke="#fff" stroke-width="2.8" stroke-dasharray="4 2.5">${ant.map((d) => `<path d="${d}"/>`).join("")}</g><g fill="#000">${todo.map((d) => `<path d="${d}"/>`).join("")}</g>${lapiz(prim, 2, "#000", 1)}</mask>`);
    ac.push(`<rect class="anterior" x="0" y="0" width="${VW}" height="${VH}" fill="${C.grafito}" mask="url(#${uid}ma)" opacity=".9"/>`);
  }

  /* zonas de medida: cinta, llamada al margen y zona de toque */
  ac.push(zonas(geo, pa, P, { elegida, valores, anterior, uid }));

  // Leyenda al pie.
  const ley = anterior ? `<g font-family="${SANS}" font-size="9" fill="${C.grafito}"><line x1="22" y1="${VH - 22}" x2="40" y2="${VH - 22}" stroke="${C.grafito}" stroke-width="1.4" stroke-dasharray="4 2.5"/><text x="44" y="${VH - 19}" font-style="italic">pentimento</text></g>` : "";
  ac.push(`${ley}<text x="${VW - 22}" y="${VH - 19}" font-family="${SERIF}" font-size="9" letter-spacing="1.2" text-anchor="end" fill="${C.rotulo}" opacity=".8">AVRELIA · TAB. I</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" class="vitruvio" role="group" aria-label="Tu cuerpo a escala, como el Hombre de Vitruvio" style="font-variant-numeric:tabular-nums lining-nums">${ac.join("")}</svg>`;
}

/* Líneas interiores: clavículas, pectorales, abdomen, ingles, rodillas. A sanguina fina. */
function anatomia(g, pa, P, uid) {
  const H = g.H, mujer = g.sexo === "mujer", y = (f) => f * H, L = [];
  const lin = (pts, w = 0.6, op = 0.55) => L.push(`<path d="${curva(pts.map(P), false)}" fill="none" stroke="${C.trazo}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`);
  const ambos = (pts, w, op) => { lin(pts, w, op); lin(esp(pts), w, op); };
  const pe = g.pecho, ci = g.cintura, ca = g.cadera, c = g.cuello;
  const hh = g.cabeza, sh = g.hombro;
  // Clavículas: de la escotadura del esternón al hombro, con su leve S.
  const dc = mujer ? 0.006 * H : 0;
  ambos([[c * 0.28, y(0.162) + dc], [c * 0.8, y(0.159) + dc], [lerp(c, sh, 0.5), y(0.164) + dc], [sh * 0.8, y(0.166) + dc]], mujer ? 0.5 : 0.65, mujer ? 0.35 : 0.55);
  // Esternocleidomastoideo: de detrás de la oreja a la escotadura; la mandíbula lo monta.
  ambos([[hh * 0.3, hh * 0.66], [c * 0.72, y(0.128)], [c * 0.42, y(0.15) + dc], [c * 0.16, y(0.161) + dc]], 0.55, mujer ? 0.35 : 0.5);
  // Trapecio: la caída del cuello al hombro, por detrás de la clavícula.
  ambos(pa.trapecio.slice(1, 4).map(([x, yy]) => [x - 0.3 * g.u, yy + 1.1 * g.u]), 0.4, 0.35);
  if (!mujer) {
    // Pectoral firme: borde inferior casi horizontal que sube a la axila. Esternón corto, sin escote.
    const ax = pa.axila, yAx = ax.y + ax.r * 0.35, s = g.u;
    // Borde del pectoral: casi horizontal bajo el pezón y luego en diagonal hacia el brazo.
    ambos([[1.5 * s, y(0.271)], [pe * 0.35, y(0.277)], [pe * 0.62, y(0.272)], [ax.x * 0.9, lerp(y(0.262), yAx, 0.4)], [ax.x + ax.r * 0.7, yAx]], 0.6, 0.5);
    lin([[0, y(0.215)], [0, y(0.268)]], 0.4, 0.3);
    for (const l of [1, -1]) {
      const fr = [[pe * 0.22, y(0.277)], [pe * 0.62, y(0.275)], [pe * 0.84, lerp(y(0.27), yAx, 0.5) + 0.5], [pe * 0.8, y(0.279) + 0.6], [pe * 0.55, y(0.283)], [pe * 0.25, y(0.282)]].map(([x, yy]) => P([x * l, yy]));
      L.push(`<path d="${curva(fr)}" fill="url(#${uid}h)" opacity="${l > 0 ? 0.45 : 0.2}"/>`);
    }
    // Arco costal suave y rectos del abdomen.
    ambos([[0, y(0.305)], [pe * 0.35, y(0.33)], [pe * 0.62, y(0.36)], [pe * 0.72, y(0.375)]], 0.5, 0.22);
    lin([[0, y(0.29)], [0, y(0.38)]], 0.45, 0.3);
    const tripa = g.tripa;
    if (tripa < 0.6) for (const f of [0.318, 0.345, 0.372]) ambos([[0.6, y(f)], [ci * 0.18, y(f) - 0.5], [ci * 0.34, y(f) + 0.2]], 0.5, 0.25 * (1 - tripa / 0.6));
    if (tripa > 0.4) ambos([[ci * 0.25, y(0.425) + tripa], [ci * 0.6, y(0.418)], [ci * 0.85, y(0.4)]], 0.5, 0.15 + tripa * 0.25);
  } else {
    // Pecho: curva inferior de cada seno.
    const pr = clamp((pe - g.cintura) / 18, 0.4, 1.3);
    // Senos más altos (≈1/4 de cabeza) y más al centro; el arco de fuera sube hasta el costado, con un leve bulto bajo la axila.
    // Como en la estatuaria clásica: volumen que nace bajo la clavícula, pliegue inferior y sombra propia, sin detalle.
    const dy = -0.24 * g.cabeza, ax = pa.axila, yP = (f) => y(f) + dy;
    ambos([[pe * 0.1, yP(0.272)], [pe * 0.25, yP(0.29) + pr], [pe * 0.48, yP(0.293) + pr], [pe * 0.7, yP(0.28)], [pe * 0.84, yP(0.262)], [ax.x + 0.2, ax.y + ax.r * 1.25]], 0.65, 0.5);
    ambos([[pe * 0.36, yP(0.2)], [pe * 0.62, yP(0.215)], [pe * 0.8, yP(0.235)]], 0.4, 0.18);   // arranque, bajo el pectoral
    for (const l of [1, -1]) {
      const fr = [[pe * 0.2, yP(0.288) + pr], [pe * 0.48, yP(0.296) + pr], [pe * 0.72, yP(0.282)], [pe * 0.84, yP(0.268)], [pe * 0.7, yP(0.292) + pr * 0.5], [pe * 0.45, yP(0.303) + pr], [pe * 0.22, yP(0.296) + pr]].map(([x, yy]) => P([x * l, yy]));
      L.push(`<path d="${curva(fr)}" fill="url(#${uid}h)" opacity="${l > 0 ? 0.45 : 0.22}"/>`);
    }
    L.push(`<g clip-path="url(#${uid}ct)"><ellipse cx="${f1(P([pe * 0.62, 0])[0])}" cy="${f1(P([0, yP(0.262)])[1])}" rx="${f1(pe * 0.3)}" ry="${f1(pe * 0.3)}" fill="url(#${uid}som)" opacity=".55"/><ellipse cx="${f1(P([pe * 0.45, 0])[0])}" cy="${f1(P([0, yP(0.3)])[1])}" rx="${f1(pe * 0.36)}" ry="2.6" fill="url(#${uid}som)"/><ellipse cx="${f1(P([-pe * 0.45, 0])[0])}" cy="${f1(P([0, yP(0.3)])[1])}" rx="${f1(pe * 0.36)}" ry="2.6" fill="url(#${uid}som)" opacity=".55"/></g>`);
    lin([[0, y(0.32)], [0, y(0.37)]], 0.4, 0.25);
  }
  // Ombligo.
  const om = P([0, y(NAV)]);
  L.push(`<path d="M${f1(om[0] - 1.6)},${f1(om[1] - 0.4)}q1.6,2 3.2,0" fill="none" stroke="${C.trazo}" stroke-width=".7" opacity=".75"/>`);
  // Ingles en V hacia un pubis sencillo.
  // Ingles en V desde las caderas hasta un pubis que acaba en una U suave (decoro de la estatuaria).
  ambos([[ca * 0.86, y(0.425)], [ca * 0.62, y(0.455)], [ca * 0.36, y(0.482)], [ca * 0.22, y(0.494)]], 0.55, 0.45);
  lin([[-ca * 0.22, y(0.494)], [-ca * 0.13, y(0.503)], [0, y(0.507)], [ca * 0.13, y(0.503)], [ca * 0.22, y(0.494)]], 0.5, 0.42);
  // Sartorio, apenas: de la cresta ilíaca a la cara interna de la rodilla.
  ambos([[ca * 0.84, y(0.47)], [g.piernaX * 0.85, y(0.57)], [g.rodillaX - g.rodilla * 0.6, y(0.68)]], 0.4, 0.18);
  // Surco deltopectoral y lente rayada bajo el deltoides (lado en sombra).
  const de = g.deltoide;
  ambos([[pe * 0.98, g.yBrazo + de * 0.6], [pe * 1.02, g.yBrazo - de * 0.1], [sh * 0.88, y(0.171)]], 0.5, 0.4);
  {
    const lente = [[sh * 0.95, g.yBrazo + de * 0.55], [sh * 1.1, g.yBrazo + de * 0.8], [sh * 1.25, g.yBrazo + de * 0.75], [sh * 1.1, g.yBrazo + de * 0.95]].map(P);
    L.push(`<path d="${curva(lente)}" fill="url(#${uid}h)" opacity=".45"/>`);
  }
  // Sombra bajo el pecho/costado derecho y en la cadera.
  L.push(`<ellipse cx="${f1(P([g.cintura * 0.86, 0])[0])}" cy="${f1(P([0, y(0.36)])[1])}" rx="${f1(g.cintura * 0.3)}" ry="${f1(H * 0.06)}" fill="url(#${uid}som)"/>`);
  // Rodillas (rótula) y tobillos.
  for (const l of [1, -1]) {
    const p = l > 0 ? pa.piernaJ : pa.piernaJ2, i = 5, cpt = p.C[i], q = (pts) => (l > 0 ? pts : esp(pts));
    const r = g.rodilla;
    lin(q([[cpt[0] - r * 0.4, cpt[1] + r * 0.62], [cpt[0], cpt[1] + r * 0.72], [cpt[0] + r * 0.38, cpt[1] + r * 0.62]]), 0.45, 0.25);  // arco plano bajo la rótula
    // Vasto interno: lágrima sobre la rodilla, del lado de dentro.
    const ins = p.C[4];
    lin(q([[ins[0] - g.muslo * 0.15, ins[1] - g.muslo * 1.4], [ins[0] - g.muslo * 0.55, ins[1] - g.muslo * 0.2], [cpt[0] - r * 0.6, cpt[1] - r * 0.4]]), 0.45, 0.4);
    // Deltoides y bíceps en el brazo horizontal.
    const b = pa.brazoH, bc = b.C[2], bc2 = b.C[5];
    lin(q([[bc2[0] - 2, bc2[1] + g.biceps * 0.15], [b.C[6][0], b.C[6][1] + g.codo * 0.1]]), 0.4, 0.35);
    // Empeine y dedos del pie.
    p.pieLineas.forEach((pl, k) => lin(q(pl), k ? 0.35 : 0.45, k ? 0.35 : 0.4));
    // Dedos.
    const en = (t, a) => add(add(b.J, b.u, t * b.L), b.n, a), tm = g.tMuneca;
    for (const k of [0.5, 0.05, -0.42]) lin(q([en(lerp(tm, 1, 0.5), k * g.mano), en(lerp(tm, 1, 0.94), k * g.mano * 0.55)]), 0.3, 0.4);
  }
  // Nada de la anatomía del cuello se ve dentro de la cara: se recorta con la silueta de la cabeza.
  return `<mask id="${uid}sc" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/><path d="${curva(pa.cabeza.map(P))}" fill="#000"/></mask><g mask="url(#${uid}sc)">${L.join("")}</g>`;
}

/* La cabeza: clásica y serena. Pelo corto romano (o recogido, en la mujer) como una masa con trazos ligeros; rasgos apenas, modelados con rayado. */
function cabeza(g, pa, P, uid) {
  const hh = pa.hh, mujer = g.sexo === "mujer", L = [], k = mujer ? 0.94 : 1;
  const Q = ([x, y]) => P([x * hh * k, y * hh]);
  const lin = (pts, w, op) => L.push(`<path d="${curva(pts.map(Q), false)}" fill="none" stroke="${C.trazo}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`);
  const ambos = (pts, w, op) => { lin(pts, w, op); lin(esp(pts), w, op); };
  const rayado = (cx, cy, rx, ry, op) => { const c = Q([cx, cy]); L.push(`<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(rx * hh)}" ry="${f1(ry * hh)}" fill="url(#${uid}h)" opacity="${op}"/>`); };
  // Mandíbula: monta sobre el cuello.
  ambos([[0.312, 0.735], [0.29, 0.78], [0.2, 0.9], [0.1, 0.97], [0, 0.995]], 0.8, 0.75);
  // Orejas, entre la ceja y la base de la nariz.
  for (const l of [1, -1]) lin([[0.386 * l, 0.4], [0.41 * l, 0.425], [0.423 * l, 0.5], [0.4 * l, 0.615], [0.355 * l, 0.66]], 0.7, mujer ? 0 : 0.75);
  // Pelo: una masa; sólo su contorno exterior (que es el de la cabeza) lleva línea. Rizos cortos en C.
  const fuera = pa.peloFuera;
  const dentro = mujer
    ? [[0.36, 0.6], [0.355, 0.42], [0.33, 0.26], [0.22, 0.17], [0.08, 0.15], [0, 0.155]]
    : [[0.362, 0.45], [0.355, 0.3], [0.31, 0.2], [0.18, 0.155], [0.06, 0.15], [0, 0.152]];
  const masa = [...fuera, ...dentro, ...esp(dentro).reverse().slice(1), ...esp(fuera).reverse().slice(0, -1)];
  const dPelo = curva(masa.map(Q));
  L.push(`<path d="${dPelo}" fill="${C.carne}" opacity=".6"/><path d="${dPelo}" fill="url(#${uid}h)" opacity=".18"/>`);
  // Trazos ligeros que peinan el pelo corto hacia delante, siguiendo el cráneo (sin rizos).
  if (mujer) {
    // Peinado romano: raya al medio, ondas que bajan a cubrir las orejas y un moño pequeño arriba.
    for (const [d, op] of [[0, 0.32], [0.06, 0.25], [0.12, 0.2]]) ambos([[0.03, 0.06 + d], [0.12, 0.07 + d], [0.2, 0.1 + d], [0.26, 0.14 + d], [0.31, 0.21 + d], [0.36, 0.28 + d], [0.385, 0.38 + d]], 0.4, op);
    ambos([[0.37, 0.27], [0.4, 0.33], [0.385, 0.4], [0.405, 0.47], [0.385, 0.55]], 0.4, 0.3);
    lin([[-0.07, 0.008], [-0.035, -0.012], [0, -0.018], [0.035, -0.012], [0.07, 0.008]], 0.45, 0.4);
    lin([[-0.04, 0.0], [0, -0.006], [0.04, 0.0]], 0.35, 0.3);
  }
  else { ambos([[0.02, 0.03], [0.14, 0.06], [0.24, 0.1]], 0.4, 0.3); ambos([[0.12, 0.13], [0.24, 0.11], [0.32, 0.17]], 0.38, 0.25); ambos([[0.25, 0.03], [0.33, 0.09], [0.37, 0.2]], 0.35, 0.22); }
  if (!mujer) ambos([[0.36, 0.43], [0.38, 0.3], [0.36, 0.19]], 0.35, 0.28);
  if (mujer) lin([[0, 0.16], [0, 0.03]], 0.4, 0.35);   // raya al medio
  // Rasgos: ojos a media cabeza; cuencas y base de la nariz modeladas a rayado.
  const cuenca = (cx, op) => { const c = Q([cx, 0.475]); L.push(`<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(0.11 * hh)}" ry="${f1(0.06 * hh)}" fill="url(#${uid}som)" opacity="${op}"/>`); };
  cuenca(0.15, 0.55); cuenca(-0.15, 0.35);
  rayado(0.035, 0.675, 0.06, 0.022, 0.55); rayado(0.22, 0.62, 0.07, 0.1, 0.16); rayado(0.06, 0.86, 0.09, 0.03, 0.3);
  if (mujer) ambos([[0.06, 0.43], [0.15, 0.4], [0.25, 0.425]], 0.5, 0.5);  // cejas finas y altas
  else ambos([[0.05, 0.445], [0.14, 0.42], [0.25, 0.435]], 0.65, 0.55);      // cejas
  ambos([[0.085, 0.505], [0.12, 0.485], [0.165, 0.482], [0.215, 0.5]], 0.55, 0.6);   // párpado superior
  ambos([[0.1, 0.512], [0.15, 0.522], [0.2, 0.508]], 0.35, 0.25);                     // párpado inferior
  for (const l of [1, -1]) { const c = Q([0.15 * l, 0.5]); L.push(`<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1((mujer ? 0.025 : 0.022) * hh)}" fill="${C.trazo}" opacity=".45"/>`); }
  lin([[0.035, 0.5], [0.045, 0.6], [0.065, 0.645]], 0.4, 0.35);                     // dorso, en sombra
  const al = mujer ? 0.8 : 1;
  ambos([[0.075, 0.64], [0.085, 0.665], [0.05, 0.68], [0.02, 0.675]].map(([x, yy]) => [x * al, lerp(0.66, yy, al)]), 0.5, 0.5);  // aletas y base
  if (mujer) {
    lin([[-0.08, 0.77], [-0.025, 0.758], [0, 0.768], [0.025, 0.758], [0.08, 0.77]], 0.5, 0.45);  // arco de Cupido
    lin([[-0.05, 0.808], [0, 0.815], [0.05, 0.808]], 0.4, 0.35);                                // labio inferior
  } else {
    lin([[-0.09, 0.77], [-0.03, 0.762], [0, 0.766], [0.03, 0.762], [0.09, 0.77]], 0.5, 0.45);  // boca
    lin([[-0.05, 0.805], [0, 0.812], [0.05, 0.805]], 0.35, 0.25);                                // labio inferior
  }
  return L.join("");
}

/* Las ocho cintas con sus llamadas. */
function zonas(g, pa, P, { elegida, valores, anterior, uid }) {
  const H = g.H, y = g.y, out = [];
  const leer = (z) => {
    const v = valores?.[z];
    if (v == null) return { cm: valores ? null : g.m[z], medida: !valores };
    if (typeof v === "object") return { cm: v.cm ?? (v.medida === false ? g.m[z] : null), medida: v.medida !== false && v.cm != null };
    return { cm: Number(v), medida: true };
  };
  const def = cintas(g, pa);
  let defA = null, PA = null;
  if (anterior?.H) {
    const topA = CY - NAV * anterior.H * K;
    PA = ([x, yy]) => [CX + x * K, topA + yy * K];
    defA = cintas(anterior, partes(anterior));
  }
  // Columnas al margen: reparto sin solapes.
  const X_IZQ = 18, X_DER = 382, ANCHO_COL = 62, GAP = 56, Y_MIN = 66, Y_MAX = VH - 52;
  for (const d of def) {
    const [a, b] = d.ext.map(P);
    d.a = a; d.b = b;
    d.ancla = d.col < 0 ? (a[0] < b[0] ? a : b) : (a[0] > b[0] ? a : b);
    if (d.vertical) d.ancla = a[1] < b[1] ? a : b;
    d.cy = d.ancla[1];
  }
  for (const col of [-1, 1]) {
    const L = def.filter((d) => d.col === col).sort((m, n) => m.cy - n.cy);
    const sep = (d) => GAP + (d.z === elegida ? 20 : 0);
    L.forEach((d, i) => { d.cy = Math.max(d.cy, i ? L[i - 1].cy + sep(L[i - 1]) : Y_MIN); });
    for (let i = L.length - 1; i >= 0; i--) { const lim = i === L.length - 1 ? Y_MAX - (L[i].z === elegida ? 20 : 0) : L[i + 1].cy - sep(L[i]); if (L[i].cy > lim) L[i].cy = lim; }
  }

  const orden = ["cuello", "pecho", "cintura", "gluteo", "cadera", "biceps", "cuadriceps", "gemelo"];
  for (const z of orden) {
    const d = def.find((q) => q.z === z), activa = elegida === z, v = leer(z);
    const { a, b } = d;
    // Cinta: arco frontal (la cinta rodea el cuerpo) y arco trasero insinuado.
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, sag = Math.min(4.2, len * 0.09) * (d.vertical ? 1 : 1);
    const ext = 1.6, a2 = [a[0] - (dx / len) * ext, a[1] - (dy / len) * ext], b2 = [b[0] + (dx / len) * ext, b[1] + (dy / len) * ext];
    const sgn = d.vertical ? -1 : 1; // en el brazo, la cinta se curva hacia el hombro
    const ctrl = [(a2[0] + b2[0]) / 2 + nx * sag * 2 * sgn, (a2[1] + b2[1]) / 2 + ny * sag * 2 * sgn];
    const ctrlB = [(a2[0] + b2[0]) / 2 - nx * sag * 1.6 * sgn, (a2[1] + b2[1]) / 2 - ny * sag * 1.6 * sgn];
    const dCinta = `M${f1(a2[0])},${f1(a2[1])}Q${f1(ctrl[0])},${f1(ctrl[1])} ${f1(b2[0])},${f1(b2[1])}`;
    const dTras = `M${f1(a2[0])},${f1(a2[1])}Q${f1(ctrlB[0])},${f1(ctrlB[1])} ${f1(b2[0])},${f1(b2[1])}`;
    const col = activa ? C.oro : C.tinta;
    // Muescas de calibre en los extremos.
    const tick = (p) => `<line x1="${f1(p[0] - nx * 2.2)}" y1="${f1(p[1] - ny * 2.2)}" x2="${f1(p[0] + nx * 2.2)}" y2="${f1(p[1] + ny * 2.2)}"/>`;
    // Cinta anterior: dónde llegaban antes sus extremos, en pátina.
    let fantasma = "";
    if (defA && Math.abs(anterior.m[z] - g.m[z]) >= 0.5) {
      const dA = defA.find((q) => q.z === z), [aA, bA] = dA.ext.map(PA);
      const tk = (p, q) => `<path d="M${f1(q[0])},${f1(q[1])}L${f1(p[0])},${f1(p[1])}" stroke-dasharray="1.2 1.2"/><line x1="${f1(p[0] - nx * 3.2)}" y1="${f1(p[1] - ny * 3.2)}" x2="${f1(p[0] + nx * 3.2)}" y2="${f1(p[1] + ny * 3.2)}"/>`;
      fantasma = `<g stroke="${C.grafito}" stroke-width=".9" fill="none">${tk(aA, a)}${tk(bA, b)}</g>`;
    }
    // Llamada.
    const izq = d.col < 0, xc = izq ? X_IZQ : X_DER, xBorde = izq ? X_IZQ + ANCHO_COL : X_DER - ANCHO_COL;
    const an = d.ancla, codoX = izq ? Math.min(an[0] - 6, xBorde + 10) : Math.max(an[0] + 6, xBorde - 10);
    const cy = d.cy, yl = cy - 6;
    const lider = `M${f1(an[0])},${f1(an[1])}L${f1(codoX)},${f1(an[1] === yl ? yl : an[1])}L${f1(izq ? xBorde + 4 : xBorde - 4)},${f1(yl)}L${f1(xc)},${f1(yl)}`;
    const anc = izq ? "start" : "end";
    const num = v.cm == null ? "—" : fmt(v.cm);
    // Sección (sólo la zona elegida): elipse del contorno actual y, si la hay, la anterior a trazos.
    const r = g.r[z] || 1.2, escala = 0.6;
    const wNow = (g.m[z] / Math.PI) * (2 * r / (1 + r)) * escala, hNow = wNow / r;
    let seccion = "", nota = "", medir = "";
    const dif = anterior?.m ? g.m[z] - anterior.m[z] : 0, hayDif = Math.abs(dif) >= 0.5;
    const sx = izq ? xc + wNow / 2 + 1 : xc - wNow / 2 - 1, sy = cy + 22 + hNow / 2;
    if (activa) {
      seccion = `<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(wNow / 2)}" ry="${f1(hNow / 2)}" fill="url(#${uid}h)" stroke="${C.trazo}" stroke-width=".7"/><circle cx="${f1(sx)}" cy="${f1(sy)}" r=".7" fill="${C.trazo}"/>`;
      if (hayDif) {
        const wA = (anterior.m[z] / Math.PI) * (2 * r / (1 + r)) * escala, hA = wA / r;
        seccion = `<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(wA / 2)}" ry="${f1(hA / 2)}" fill="none" stroke="${C.grafito}" stroke-width=".8" stroke-dasharray="2 1.4"/>` + seccion;
      }
    }
    const xn = activa ? (izq ? xc + wNow + 5 : xc - wNow - 5) : xc;
    if (hayDif) nota = `<text x="${f1(xn)}" y="${f1(activa ? sy + 3.3 : cy + 25)}" text-anchor="${anc}" font-family="${SANS}" font-weight="700" font-size="9.5" fill="${C.patina}">${dif > 0 ? "+" : "−"}${fmt(Math.abs(dif))}</text>`;
    if (!v.medida) medir = `<text x="${xc}" y="${f1(cy + 25)}" text-anchor="${anc}" font-family="${SERIF}" font-weight="600" font-size="8.5" letter-spacing=".4" fill="${C.oro}">+ medir</text>`;
    const altoChip = activa ? Math.max(54, 26 + hNow + 8) : 54;
    const chipX = izq ? xc - 5 : xc - ANCHO_COL - 3;
    out.push(`<g data-zona="${z}" class="zona${activa ? " es-elegida" : ""}" role="button" tabindex="0" aria-pressed="${activa}" aria-label="${ZONAS[z]}: ${v.cm == null ? "sin medir" : fmt(v.cm) + " centímetros"}" style="cursor:pointer">
<rect x="${f1(chipX)}" y="${f1(cy - 24)}" width="${ANCHO_COL + 8}" height="${f1(altoChip + 2)}" fill="${activa ? "#f8efd9" : "none"}" fill-opacity=".94" stroke="${activa || !v.medida ? C.oro : "none"}" stroke-width="${activa ? 0.7 : 0.6}" ${!v.medida ? 'stroke-dasharray="2 2"' : ""}/>
<path d="${lider}" fill="none" stroke="${activa ? C.oro : C.rotulo}" stroke-width="${activa ? 1 : 0.5}" opacity="${activa ? 1 : 0.4}"/>
<circle cx="${f1(an[0])}" cy="${f1(an[1])}" r="${activa ? 1.8 : 0.6}" fill="${activa ? C.oro : C.trazo}" opacity="${activa ? 1 : 0.35}"/>
${activa ? `<path d="${dCinta}" fill="none" stroke="${C.oroClaro}" stroke-width="7" stroke-linecap="round" opacity=".55"/>` : ""}
${activa ? `<path d="${dTras}" fill="none" stroke="${col}" stroke-width=".7" stroke-dasharray="1.2 1.6" opacity=".8"/>` : ""}
${activa ? `<path d="${dCinta}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>` : ""}
${activa ? `<g stroke="${col}" stroke-width="1">${tick(a2)}${tick(b2)}</g>` : ""}${fantasma}
<text x="${xc}" y="${f1(cy - 10)}" text-anchor="${anc}" font-family="${SERIF}" font-size="10" letter-spacing=".6" paint-order="stroke" stroke="${C.papel}" stroke-width="3" stroke-linejoin="round" fill="${activa ? "#8b6623" : C.rotulo}" font-weight="600">${ZONAS[z].toUpperCase()}</text>
<text x="${xc}" y="${f1(cy + 13)}" text-anchor="${anc}" font-family="${SERIF}" font-size="20" paint-order="stroke" stroke="${C.papel}" stroke-width="3.5" stroke-linejoin="round" fill="${activa ? C.oscuro : C.tinta}" ${v.medida ? "" : 'fill-opacity=".55" font-style="italic"'} font-weight="500">${v.medida || v.cm == null ? num : "≈" + num}<tspan font-family="${SANS}" font-size="9.5" dx="1.5" fill="${C.rotulo}" fill-opacity="1" font-style="normal">cm</tspan></text>
${seccion}${nota}${medir}
<rect class="toque" x="${f1(Math.min(a2[0], b2[0]) - (d.vertical ? 16 : 8))}" y="${f1(Math.min(a2[1], b2[1]) - (d.vertical ? 6 : 16))}" width="${f1(Math.abs(b2[0] - a2[0]) + (d.vertical ? 32 : 16))}" height="${f1(Math.max(32, Math.abs(b2[1] - a2[1]) + (d.vertical ? 12 : 32)))}" fill="#000" fill-opacity="0"/>
<rect class="toque" x="${f1(chipX)}" y="${f1(cy - 24)}" width="${ANCHO_COL + 8}" height="${f1(altoChip + 2)}" fill="#000" fill-opacity="0"/>
</g>`);
  }
  return `<g class="zonas">${out.join("")}</g>`;
}

/* Dónde va cada cinta (en cm, espacio de la figura) y a qué margen sale su llamada. */
function cintas(g, pa) {
  const y = g.y;
  // Medio ancho real del cuerpo a una altura dada (para que la cinta abrace la silueta).
  const anchoTronco = (yy) => {
    const t = pa.torsoDer; let best = t[0];
    for (let i = 0; i < t.length - 2; i++) if (t[i][1] <= yy && t[i + 1][1] >= yy) {
      const k = (yy - t[i][1]) / (t[i + 1][1] - t[i][1]); return lerp(t[i][0], t[i + 1][0], k);
    }
    return best[0];
  };
  const pierna = (yy, lado) => {
    const p = lado > 0 ? pa.piernaJ : pa.piernaJ2;
    const idx = p.C.reduce((b, c, k) => (Math.abs(c[1] - yy) < Math.abs(p.C[b][1] - yy) ? k : b), 0);
    let a = p.A[idx], b = p.B[idx];
    const xs = [a[0], b[0]].sort((m, n) => m - n);
    const pts = [[xs[0] * lado, yy], [xs[1] * lado, yy]];
    return pts.sort((m, n) => m[0] - n[0]);
  };
  const def = [];
  // [zona, extremo izq, extremo der (en cm, espacio figura), vertical?, columna]
  const tronco = (z) => { const w = anchoTronco(y[z]); return [[-w, y[z]], [w, y[z]]]; };
  const ce = g.cuello * 0.97;
  def.push({ z: "cuello", ext: [[-ce, y.cuello], [ce, y.cuello]], col: -1 });
  def.push({ z: "pecho", ext: tronco("pecho"), col: -1 });
  def.push({ z: "cintura", ext: tronco("cintura"), col: 1 });
  def.push({ z: "gluteo", ext: tronco("gluteo"), col: 1 });
  def.push({ z: "cadera", ext: tronco("cadera"), col: -1 });
  {
    const b = pa.brazoH, i = 4; // t = 0.2, el vientre del bíceps
    def.push({ z: "biceps", ext: [b.A[i], b.B[i]], col: 1, vertical: true });
  }
  def.push({ z: "cuadriceps", ext: pierna(y.cuadriceps, 1), col: 1 });
  def.push({ z: "gemelo", ext: pierna(y.gemelo, -1), col: -1 });

  return def;
}
