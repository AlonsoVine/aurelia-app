import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase, sembrar, seccionesActivas, guardarSecciones } from "../servidor/db.mjs";
import { crearSueno, duracion, medias } from "../servidor/sueno.mjs";
import { crearAvisos } from "../servidor/avisos.mjs";
import { crearEntreno } from "../servidor/entreno.mjs";
import { crearNutricion } from "../servidor/nutricion.mjs";
import { crearProgreso } from "../servidor/progreso.mjs";
import { crearConexiones } from "../servidor/conexiones.mjs";
import { crearApi } from "../servidor/api.mjs";
import { fechaLocal, sumarDias } from "../servidor/hoy.mjs";

const ruta = (rutas, m, re) => rutas.find(([mm, r]) => mm === m && r.source === re)[2];

test("sueño: duración cruzando la medianoche y medias en torno a ella", () => {
  assert.equal(duracion("23:30", "07:15"), 465);
  assert.equal(duracion("01:00", "08:00"), 420);
  assert.equal(duracion("14:00", "14:40"), 40);
  const m = medias([
    { acostarse: "23:30", levantarse: "07:00", minutos: 450, calidad: 4 },
    { acostarse: "01:00", levantarse: "08:00", minutos: 420, calidad: null },
  ]);
  assert.deepEqual(m, { noches: 2, minutos: 435, calidad: 4, acostarse: "00:15", levantarse: "07:30", variacion: 45 });
  assert.equal(medias([]), null);
});

test("sueño: apuntar, corregir, racha, objetivo y borrar", () => {
  const db = abrirBase(":memory:");
  const s = crearSueno(db);
  const hoy = fechaLocal();
  const put = ruta(s.rutas, "PUT", "^\\/api\\/sueno\\/(\\d{4}-\\d{2}-\\d{2})$");
  const guardar = (f, b) => put(null, null, b, [null, f]);
  let e = s.estado();
  assert.deepEqual([e.hoy, e.noches.length, e.media7, e.objetivo, e.racha], [null, 0, null, 480, 0]);

  guardar(sumarDias(hoy, -3), { acostarse: "23:00", levantarse: "07:30", calidad: 4 });
  guardar(sumarDias(hoy, -2), { acostarse: "00:30", levantarse: "06:30", calidad: 2, nota: "Café tarde" });
  guardar(sumarDias(hoy, -1), { acostarse: "23:15", levantarse: "07:30", calidad: 5 });
  // Ayer cumple el objetivo; hoy sin apuntar no rompe la racha.
  assert.equal(s.racha(), 1);
  const r = guardar(hoy, { acostarse: "22:45", levantarse: "07:00", calidad: 4 });
  assert.equal(r.minutos, 495);
  e = s.estado();
  assert.equal(e.hoy.minutos, 495);
  assert.equal(e.racha, 2);
  assert.equal(e.media7.noches, 4);
  assert.equal(e.noches.find((n) => n.fecha === sumarDias(hoy, -2)).nota, "Café tarde");

  // Corregir la misma noche la reemplaza.
  guardar(sumarDias(hoy, -2), { acostarse: "23:00", levantarse: "07:00" });
  e = s.estado();
  assert.equal(e.noches.length, 4);
  assert.equal(e.noches.find((n) => n.fecha === sumarDias(hoy, -2)).calidad, null);
  assert.equal(e.racha, 4);

  assert.throws(() => guardar(sumarDias(hoy, 1), { acostarse: "23:00", levantarse: "07:00" }), /Fecha/);
  assert.throws(() => guardar(hoy, { acostarse: "25:00", levantarse: "07:00" }), /acostaste/);
  assert.throws(() => guardar(hoy, { acostarse: "07:00", levantarse: "07:05" }), /cuarto de hora/);
  assert.throws(() => guardar(hoy, { acostarse: "23:00", levantarse: "07:00", calidad: 7 }), /Calidad/);

  assert.deepEqual(s.guardarAjustes({ objetivo: 510 }), { objetivo: 510, reloj: "esfera" });
  assert.deepEqual(s.guardarAjustes({ reloj: "sol" }), { objetivo: 510, reloj: "sol" });
  assert.equal(s.estado().reloj, "sol");
  assert.throws(() => s.guardarAjustes({ reloj: "clepsidra" }), /reloj/);
  assert.equal(s.estado().racha, 0); // 8 h ya no llegan a 8 h 30
  assert.throws(() => s.guardarAjustes({ objetivo: 60 }), /objetivo/i);

  ruta(s.rutas, "DELETE", "^\\/api\\/sueno\\/(\\d{4}-\\d{2}-\\d{2})$")(null, null, null, [null, hoy]);
  assert.equal(s.estado().hoy, null);
  assert.deepEqual(s.resumen(), { anoche: null, media_7: s.estado().media7.minutos, calidad_7: 4.5, objetivo: 510, racha: 0 });
});

test("secciones: se apagan y encienden sin perder datos; salen de avisos, informe y resumen", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-secciones-"));
  const db = abrirBase(path.join(dir, "aurelia.db")); sembrar(db);
  crearEntreno(db, dir, dir);
  const nutricion = crearNutricion(db, dir, { analizarImagen: async () => ({}) });
  const progreso = crearProgreso(db, { nutricion, dirDatos: dir });
  const sueno = crearSueno(db);
  const conexiones = crearConexiones(db, { nutricion, progreso, sueno, dirBrian: null, dirDatos: dir });
  const avisos = crearAvisos(db, dir);
  avisos.ponComida((f) => nutricion.dia(f));
  const hoy = fechaLocal();
  sueno.guardar(hoy, { acostarse: "23:30", levantarse: "07:30", calidad: 4 });

  assert.deepEqual(seccionesActivas(db), { rutinas: true, sueno: true, entreno: true, comida: true });
  let r = conexiones.resumen();
  assert.deepEqual(r.secciones, { rutinas: true, sueno: true, entreno: true, comida: true });
  assert.deepEqual(r.sueno.anoche, { minutos: 480, calidad: 4 });
  assert.ok(r.comida && r.entreno && r.habitos);
  assert.match(progreso.informeSemanal(hoy).texto, /Sueño: 8 h de media en 1 noche, calidad 4 de 5\./);

  // Una clave desconocida o un valor que no es sí/no se ignoran.
  assert.deepEqual(guardarSecciones(db, { rutinas: false, comida: false, sueno: false, entreno: "no", otra: false }),
    { rutinas: false, sueno: false, entreno: true, comida: false });
  r = conexiones.resumen();
  assert.deepEqual([r.habitos, r.comida, r.sueno], [null, null, null]);
  assert.equal(r.entreno.gimnasio_semana, 0);
  const inf = progreso.informeSemanal(hoy).texto;
  assert.doesNotMatch(inf, /Hábitos|Comida|Sueño/);
  assert.match(inf, /Entreno/);
  const noche = avisos.textoResumen(hoy).cuerpo;
  assert.doesNotMatch(noche, /hábitos|Te falta|comida|Proteína/i);
  // Los avisos de hábitos callan con Rutinas apagada.
  const h = db.prepare("SELECT hora_aviso FROM habitos WHERE hora_aviso IS NOT NULL LIMIT 1").get();
  const [hh, mm] = h.hora_aviso.split(":").map(Number);
  const a = new Date(); a.setHours(hh, mm, 0, 0);
  assert.deepEqual(avisos.pendientesALaHora(a), []);

  // Al volver a encenderlas, todo sigue ahí.
  guardarSecciones(db, { rutinas: true, comida: true, sueno: true });
  assert.ok(avisos.pendientesALaHora(a).length > 0);
  assert.equal(conexiones.resumen().sueno.anoche.minutos, 480);
});

test("secciones por la API", async () => {
  const db = abrirBase(":memory:");
  const api = crearApi(db, null);
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, f) { if (ev === "data" && cuerpo) f(JSON.stringify(cuerpo)); if (ev === "end") f(); } };
    const res = { writeHead(c) { this.c = c; }, end(d) { ok({ codigo: this.c, datos: JSON.parse(d) }); } };
    api(req, res);
  });
  let r = await llamar("GET", "/api/secciones");
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.datos.lista.map((s) => s.id), ["rutinas", "entreno", "comida", "sueno"]);
  r = await llamar("PUT", "/api/secciones", { sueno: false });
  assert.equal(r.datos.activas.sueno, false);
  assert.equal((await llamar("GET", "/api/secciones")).datos.activas.sueno, false);
});
