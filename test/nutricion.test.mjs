import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase, sembrar } from "../servidor/db.mjs";
import { crearApi } from "../servidor/api.mjs";
import { crearEntreno } from "../servidor/entreno.mjs";
import { calcularObjetivos, crearNutricion } from "../servidor/nutricion.mjs";
import { crearProgreso, rangoDe, tendencia } from "../servidor/progreso.mjs";
import { actualizarFichaEntreno, crearConexiones } from "../servidor/conexiones.mjs";
import { limpiarResultado, textoPeticion } from "../servidor/vision.mjs";
import { fechaLocal } from "../servidor/hoy.mjs";
import { crearSueno } from "../servidor/sueno.mjs";

function montar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-test-"));
  fs.writeFileSync(path.join(dir, "ejercicios.json"), "[]");
  const db = abrirBase(":memory:");
  sembrar(db);
  const llamadas = [];
  const falsaFoto = async (img, op) => (llamadas.push({ img, ...op }), { tipo: "plato", alimentos: [{ nombre: "Arroz", gramos: 200, kcal: 260, proteinas: 5, hidratos: 56, azucares: 0, grasas: 1, saturadas: 0, fibra: 1, sal: 0, confianza: "alta" }], nota: null });
  const nutricion = crearNutricion(db, dir, { analizarImagen: falsaFoto, buscarFuera: async () => ({ ok: false }) });
  const progreso = crearProgreso(db, { nutricion });
  const conexiones = crearConexiones(db, { nutricion, progreso, dirBrian: null, dirDatos: dir });
  const api = crearApi(db, null, [...crearEntreno(db, dir, dir), ...nutricion.rutas, ...progreso.rutas, ...conexiones.rutas]);
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, fn) { if (ev === "data" && cuerpo) fn(JSON.stringify(cuerpo)); if (ev === "end") fn(); } };
    const res = { writeHead(c) { this.c = c; return this; }, end(d) { ok({ codigo: this.c, datos: d ? JSON.parse(d) : null }); } };
    api(req, res);
  });
  return { db, llamar, conexiones, dir, llamadas };
}

test("objetivos por Mifflin-St Jeor con déficit", () => {
  const o = calcularObjetivos({ sexo: "hombre", nacimiento: "1995-06-01", altura: 180, actividad: "moderado", ritmo: 0.5, proteina_kg: 2, grasa_kg: 0.8 }, 85, "2026-12-16");
  assert.equal(o.detalle.edad, 31);
  assert.equal(o.detalle.basal, Math.round(850 + 1125 - 155 + 5));
  assert.equal(o.proteinas, 170);
  assert.equal(o.grasas, 68);
  assert.ok(o.kcal < o.detalle.gasto && o.kcal >= o.detalle.basal);
  assert.equal(calcularObjetivos({ sexo: "hombre" }, 80), null);
});

test("registro de comida, edición y totales", async () => {
  const { llamar } = montar();
  let r = await llamar("POST", "/api/comida/registro", { comida: "desayuno", nombre: "Tostada", gramos: 50, kcal: 130, proteinas: 4 });
  assert.equal(r.codigo, 200);
  assert.equal(r.datos.totales.kcal, 130);
  const id = r.datos.items[0].id;
  r = await llamar("PUT", `/api/comida/registro/${id}`, { gramos: 100 });
  assert.equal(r.datos.totales.kcal, 260);
  r = await llamar("POST", "/api/comida/registro", { comida: "nada", nombre: "X", gramos: 1 });
  assert.equal(r.codigo, 400);
  r = await llamar("DELETE", `/api/comida/registro/${id}`);
  assert.equal(r.datos.items.length, 0);
});

test("foto: se guarda, se analiza y se aprende el alimento", async () => {
  const { llamar } = montar();
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
  const a = await llamar("POST", "/api/comida/analizar", { imagen: jpeg });
  assert.equal(a.codigo, 200);
  assert.equal(a.datos.alimentos[0].nombre, "Arroz");
  const r = await llamar("POST", "/api/comida/lote", { comida: "comida", foto: a.datos.foto, items: a.datos.alimentos });
  assert.equal(r.datos.totales.kcal, 260);
  const al = await llamar("GET", "/api/alimentos?q=arroz");
  assert.equal(al.datos.lista[0].kcal, 130); // por 100 g
  const mal = await llamar("POST", "/api/comida/analizar", { imagen: Buffer.from("hola").toString("base64") });
  assert.equal(mal.codigo, 400);
});

test("foto: reanalizar con corrección usa la misma foto y el análisis anterior", async () => {
  const { llamar, llamadas, dir } = montar();
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
  const a = await llamar("POST", "/api/comida/analizar", { imagen: jpeg, comentario: "crema casera" });
  const anterior = { nota: "x", alimentos: [{ nombre: "Crema", gramos: 350, kcal: 157, raro: "fuera" }] };
  const b = await llamar("POST", "/api/comida/analizar", { foto: a.datos.foto, comentario: "crema casera", correccion: "llevaba nata y aceite", anterior });
  assert.equal(b.codigo, 200);
  assert.equal(b.datos.foto, a.datos.foto);
  const ultima = llamadas.at(-1);
  assert.deepEqual(ultima.img, [jpeg]);
  assert.equal(ultima.correccion, "llevaba nata y aceite");
  assert.equal(ultima.comentario, "crema casera");
  assert.equal(ultima.anterior.alimentos[0].gramos, 350);
  assert.equal(ultima.anterior.alimentos[0].raro, undefined);
  assert.equal(fs.readdirSync(path.join(dir, "fotos", a.datos.foto.split("/")[0])).length, 1);
  assert.equal((await llamar("POST", "/api/comida/analizar", { foto: a.datos.foto })).codigo, 400);
  assert.equal((await llamar("POST", "/api/comida/analizar", { foto: "2026-01/no-existe.jpg", correccion: "x" })).codigo, 404);
});

test("foto: varias fotos del mismo plato (el plato y la etiqueta) van juntas a Claude", async () => {
  const { llamar, llamadas, dir } = montar();
  const j1 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]).toString("base64"), j2 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 2]).toString("base64");
  const a = await llamar("POST", "/api/comida/analizar", { imagenes: [j1, `data:image/jpeg;base64,${j2}`], comentario: "pasta con ricota" });
  assert.equal(a.codigo, 200);
  assert.equal(a.datos.fotos.length, 2);
  assert.equal(a.datos.foto, a.datos.fotos[0]);
  assert.deepEqual(llamadas.at(-1).img, [j1, j2]);
  // Reanalizar manda las dos fotos guardadas otra vez.
  const b = await llamar("POST", "/api/comida/analizar", { fotos: a.datos.fotos, correccion: "la ricota era de 250 g", anterior: { alimentos: [] } });
  assert.equal(b.codigo, 200);
  assert.deepEqual(b.datos.fotos, a.datos.fotos);
  assert.equal(llamadas.at(-1).img.length, 2);
  assert.equal(fs.readdirSync(path.join(dir, "fotos", a.datos.foto.split("/")[0])).length, 2);
  // Más de cuatro, o una que no es JPEG, no vale (y no deja fotos sueltas).
  assert.equal((await llamar("POST", "/api/comida/analizar", { imagenes: [j1, j1, j1, j1, j1] })).codigo, 400);
  assert.equal((await llamar("POST", "/api/comida/analizar", { imagenes: [j1, Buffer.from("hola").toString("base64")] })).codigo, 400);
  assert.equal(fs.readdirSync(path.join(dir, "fotos", a.datos.foto.split("/")[0])).length, 2);
});

test("petición a Claude con varias fotos", () => {
  assert.equal(textoPeticion({ nFotos: 2 }), "Te paso 2 fotos de la misma comida: júntalas en un solo análisis.");
});

test("petición a Claude al reanalizar", () => {
  assert.equal(textoPeticion(), "Analiza esta foto.");
  const t = textoPeticion({ comentario: "casera", anterior: { alimentos: [] }, correccion: "con nata" });
  assert.match(t, /Comentario del usuario: casera/);
  assert.match(t, /análisis anterior/);
  assert.match(t, /Corrección del usuario: con nata/);
});

test("limpiar respuesta de Claude", () => {
  const r = limpiarResultado('```json\n{"tipo":"plato","alimentos":[{"nombre":"Huevo","gramos":"60","kcal":90.44}]}\n```');
  assert.equal(r.alimentos[0].gramos, 60);
  assert.equal(r.alimentos[0].kcal, 90.4);
  assert.equal(r.alimentos[0].confianza, "media");
});

test("peso, tendencia, rango y progreso", async () => {
  const { llamar } = montar();
  await llamar("PUT", "/api/perfil", { perfil: { sexo: "hombre", nacimiento: "1995-01-01", altura: 180, peso_inicial: 90, peso_ideal: 82 } });
  const p = await llamar("POST", "/api/peso", { kg: 88 });
  assert.equal(p.datos.actual, 88);
  assert.equal(p.datos.avance, 0.25);
  assert.equal(p.datos.imc, 27.2);
  const t = tendencia([{ fecha: "2026-12-01", kg: 90 }, { fecha: "2026-12-03", kg: 88 }, { fecha: "2026-12-20", kg: 86 }]);
  assert.deepEqual(t.map((x) => x.tendencia), [90, 89, 86]);
  assert.equal(rangoDe(0).nombre, "Tirón");
  assert.equal(rangoDe(1200).nombre, "Decurión");
  assert.equal(rangoDe(99999).siguiente, null);
  await llamar("POST", "/api/marcar", { habito_id: 1, fecha: fechaLocal(), cantidad: 1 });
  const g = await llamar("GET", "/api/progreso");
  assert.equal(g.codigo, 200);
  assert.ok(g.datos.juego.xp > 0);
  assert.ok(g.datos.juego.coronas.find((c) => c.id === "primer-paso").hecho);
  assert.ok([365, 366].includes(g.datos.analisis.mapa.length) && g.datos.analisis.mapa[0].fecha.endsWith("-01-01"));
  const m = await llamar("POST", "/api/metas", { titulo: "Llegar a 85", tipo: "peso", valor: 85 });
  assert.equal(m.codigo, 200);
  const r = await llamar("GET", "/api/resumen");
  assert.equal(r.datos.peso.actual, 88);
});

test("coronas de largo plazo: escaleras, ids únicos y pax romana", async () => {
  const { llamar, db } = montar();
  await llamar("PUT", "/api/perfil", { perfil: { sexo: "hombre", nacimiento: "1995-01-01", altura: 180, peso_inicial: 90, peso_ideal: 82 } });
  const pesar = db.prepare("INSERT INTO pesos (fecha, kg) VALUES (?, ?)");
  pesar.run("2026-01-01", 81.8); pesar.run("2026-02-20", 83.2); pesar.run("2026-04-15", 82.4);
  let c = (await llamar("GET", "/api/progreso")).datos.juego.coronas;
  const ids = c.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["sesiones-100", "semanas-gym-52", "comida-365", "completos-1000", "kilos-10", "racha-365"]) assert.ok(ids.includes(id), id);
  const pax = c.find((x) => x.id === "pax-romana");
  assert.ok(pax.hecho); // 104 días sin pasar de 83,5 kg desde que llegó a 82
  assert.equal(c.find((x) => x.id === "pesadas-100").progreso, 0.03);
  pesar.run("2026-04-20", 84); // se pasa: vuelve a empezar
  c = (await llamar("GET", "/api/progreso")).datos.juego.coronas;
  const pax2 = c.find((x) => x.id === "pax-romana");
  assert.equal(pax2.progreso, 0);
  assert.ok(pax2.hecho); // ganada una vez, se queda
});

test("coronas nuevas: Vitruvio, sueño por secciones y doble corona", async () => {
  const { llamar, db } = montar();
  crearSueno(db);
  const medir = db.prepare("INSERT INTO medidas (fecha, parte, cm) VALUES (?, ?, ?)");
  for (const p of ["cuello", "pecho", "biceps", "cintura", "cadera", "gluteo", "cuadriceps", "gemelo"]) medir.run("2026-11-01", p, 40);
  medir.run("2026-12-01", "cintura", 34);
  const noche = db.prepare("INSERT INTO sueno (fecha, acostarse, levantarse, minutos) VALUES (?, '23:00', '07:00', ?)");
  for (let d = 1; d <= 7; d++) noche.run(`2026-12-0${d}`, d === 4 ? 420 : 480);
  let c = (await llamar("GET", "/api/progreso")).datos.juego.coronas;
  const ids = c.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(c.find((x) => x.id === "vitruvio").hecho);
  assert.equal(c.find((x) => x.id === "vitruvio").nombre, "Hombre de Vitruvio");
  assert.ok(c.find((x) => x.id === "cingulo").hecho);
  assert.ok(c.find((x) => x.id === "primera-vigilia").hecho);
  assert.equal(c.find((x) => x.id === "racha-sueno-7").progreso, 3 / 7); // la noche corta rompe la racha
  const doble = c.at(-1);
  assert.equal(doble.id, "doble-corona");
  assert.ok(!doble.hecho && doble.progreso > 0 && doble.progreso < 1);
  // Con Sueño apagado, sus coronas no salen ni cuentan para la doble.
  await llamar("PUT", "/api/secciones", { sueno: false });
  c = (await llamar("GET", "/api/progreso")).datos.juego.coronas;
  assert.ok(!c.some((x) => /^(primera-vigilia|noches-|racha-sueno-)/.test(x.id)));
  assert.ok(c.some((x) => x.id === "doble-corona"));
  // Con todo encendido, el número de coronas (sin la doble) es par: la rejilla de dos en dos queda llena.
  await llamar("PUT", "/api/secciones", { sueno: true });
  c = (await llamar("GET", "/api/progreso")).datos.juego.coronas;
  assert.equal((c.length - 1) % 2, 0);
});

test("ficha de Entreno de Brian: añade sesiones, compacta y pone el peso", () => {
  const ficha = `---\nactualizado: 2026-11-20\n---\n# Entreno\n\n## Sesiones del mes\n<!-- Una línea por sesión: - AAAA-MM-DD — gym | casa -->\n- 2026-11-10 — gym\n\n## Resumen de meses\n<!-- Una línea por mes compactado: - AAAA-MM: N gym, M casa -->\n\n## Peso\n| Mes | Peso (kg) |\n|---|---|\n\n## Ideas\n`;
  const r = actualizarFichaEntreno(ficha, [{ fecha: "2026-12-15", lugar: "gimnasio" }, { fecha: "2026-12-16", lugar: "casa" }], { "2026-12": 84.5 }, "2026-12-16");
  assert.match(r.texto, /- 2026-12-15 — gym\n- 2026-12-16 — casa/);
  assert.doesNotMatch(r.texto, /2026-11-10/);
  assert.match(r.texto, /- 2026-11: 1 gym, 0 casa/);
  assert.match(r.texto, /\| 2026-12 \| 84,5 \|/);
  assert.match(r.texto, /actualizado: 2026-12-16/);
  assert.match(r.texto, /## Ideas/);
  const otra = actualizarFichaEntreno(r.texto, [{ fecha: "2026-12-15", lugar: "gimnasio" }], { "2026-12": 84.5 }, "2026-12-16");
  assert.equal(otra.cambios, 0);
  assert.equal(otra.texto, r.texto);
});

test("copia diaria de la base: una por día y solo las 14 últimas", () => {
  const { conexiones, dir } = montar();
  for (let i = 1; i <= 16; i++) conexiones.copiaDiaria(`2026-11-${String(i).padStart(2, "0")}`);
  const copias = fs.readdirSync(path.join(dir, "copias"));
  assert.equal(copias.length, 14);
  assert.ok(copias.includes("aurelia-2026-11-16.db") && !copias.includes("aurelia-2026-11-02.db"));
});

test("ficha de Entreno: conserva notas y líneas ajenas, y sin resumen no compacta", () => {
  const ficha = `# Entreno\n\n## Sesiones del mes\n<!-- c -->\nOjo: la rodilla.\n- 2026-12-03 — gym (pierna)\n- 2026-11-10 — casa\n\n## Peso\n| Mes | Peso (kg) |\n|---|---|\n\n## Ideas\n`;
  const r = actualizarFichaEntreno(ficha, [{ fecha: "2026-12-03", lugar: "gimnasio" }, { fecha: "2026-12-15", lugar: "gimnasio" }], {}, "2026-12-16");
  assert.match(r.texto, /Ojo: la rodilla\./);
  assert.match(r.texto, /- 2026-12-03 — gym \(pierna\)/);
  assert.doesNotMatch(r.texto, /- 2026-12-03 — gym\n/);
  assert.match(r.texto, /- 2026-11-10 — casa/);
  assert.match(r.texto, /- 2026-12-15 — gym/);
});

test("fotos de progreso: se guardan con su peso y se borran del disco", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-fotos-"));
  const db = abrirBase(path.join(dir, "aurelia.db")); sembrar(db);
  const nutricion = crearNutricion(db, dir, { analizarImagen: async () => ({}) });
  const progreso = crearProgreso(db, { nutricion, dirDatos: dir });
  const ruta = (m, re) => progreso.rutas.find(([mm, r]) => mm === m && r.source === re)[2];
  db.prepare("INSERT INTO pesos (fecha, kg) VALUES (?, ?)").run("2026-01-01", 97);
  const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const r = ruta("POST", "^\\/api\\/progreso\\/fotos$")(null, null, { pose: "perfil", imagen: jpeg });
  assert.equal(r.fotos.length, 1);
  assert.equal(r.fotos[0].kg, 97);
  assert.ok(fs.existsSync(path.join(dir, "progreso", r.fotos[0].archivo)));
  assert.throws(() => ruta("POST", "^\\/api\\/progreso\\/fotos$")(null, null, { pose: "lado", imagen: jpeg }));
  ruta("DELETE", "^\\/api\\/progreso\\/fotos\\/(\\d+)$")(null, null, null, [null, String(r.fotos[0].id)]);
  assert.ok(!fs.existsSync(path.join(dir, "progreso", r.fotos[0].archivo)));
});

test("informe semanal: hábitos, peso, entreno y comida", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-informe-"));
  const db = abrirBase(path.join(dir, "aurelia.db")); sembrar(db);
  crearEntreno(db, dir, dir);
  const nutricion = crearNutricion(db, dir, { analizarImagen: async () => ({}) });
  const progreso = crearProgreso(db, { nutricion, dirDatos: dir });
  for (const [f, kg] of [["2026-12-01", 99], ["2026-12-08", 98.4], ["2026-12-14", 97.6]]) db.prepare("INSERT INTO pesos (fecha, kg) VALUES (?, ?)").run(f, kg);
  const i = progreso.informeSemanal("2026-12-14");
  assert.equal(i.desde, "2026-12-08");
  assert.equal(i.entreno.sesiones, 0);
  assert.ok(i.peso.cambio < 0);
  assert.match(i.texto, /Entreno: ninguna sesión\./);
  assert.match(i.texto, /Comida: sin apuntar\./);
});

test("composición corporal: IMC, grasa por medidas o estimada y lo que falta", async () => {
  const { composicion } = await import("../servidor/progreso.mjs");
  const h = composicion({ sexo: "hombre", altura: 180, nacimiento: "1995-03-01", actividad: "moderado" }, 82, { cintura: 88, cuello: 39 }, "2026-12-17");
  assert.equal(h.imc, 25.3); assert.equal(h.grasa_metodo, "medidas"); assert.ok(h.grasa > 16 && h.grasa < 19);
  assert.equal(h.cintura_altura_categoria, "saludable");
  const m = composicion({ sexo: "mujer", altura: 165, nacimiento: "1990-01-01" }, 60, {}, "2026-12-17");
  assert.equal(m.imc_categoria, "normal"); assert.equal(m.grasa_metodo, "imc");
  assert.deepEqual(composicion({}, null).faltan, ["peso", "altura", "fecha de nacimiento"]);
});

test("miliarios: hitos entre el peso de partida y el ideal, alcanzados por la tendencia y previstos por el ritmo", async () => {
  const { hitosPeso, pasoAuto } = await import("../servidor/progreso.mjs");
  assert.equal(pasoAuto(4), 1);
  assert.equal(pasoAuto(12), 2);
  assert.equal(pasoAuto(30), 5);
  const pesos = [{ fecha: "2026-11-01", kg: 90, tendencia: 90 }, { fecha: "2026-11-20", kg: 87.5, tendencia: 88.4 }, { fecha: "2026-12-10", kg: 87, tendencia: 87.8 }];
  const h = hitosPeso({ pesos, inicial: 90, ideal: 82, actual: 87, porDia: -0.1, paso: 2, fechas: { 86: "2026-12-20", 84: "2027-03-01" }, hoy: "2026-12-17" });
  assert.deepEqual(h.lista.map((x) => x.kg), [88, 86, 84, 82]);
  assert.equal(h.lista[0].alcanzado, "2026-12-10"); // la tendencia, no la pesada suelta del día 20
  assert.equal(h.lista[1].prevista, "2026-12-27");
  assert.equal(h.lista[1].estado, "justo");
  assert.equal(h.lista[2].estado, "a-tiempo");
  assert.equal(h.siguiente, 2);
  assert.ok(h.lista.at(-1).final);
  assert.equal(hitosPeso({ inicial: 80, ideal: 80.5 }), null);
  const sube = hitosPeso({ pesos: [], inicial: 60, ideal: 64, actual: 60, porDia: 0.05, hoy: "2026-12-17" });
  assert.deepEqual(sube.lista.map((x) => x.kg), [61, 62, 63, 64]);
});
