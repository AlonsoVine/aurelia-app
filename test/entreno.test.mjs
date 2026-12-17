import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "../servidor/db.mjs";
import { crearApi } from "../servidor/api.mjs";
import { crearEntreno, unoRM } from "../servidor/entreno.mjs";

function montar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-test-"));
  fs.writeFileSync(path.join(dir, "ejercicios.json"), JSON.stringify([
    { id: "Press_Banca", nombre: "Press de banca con barra", nombre_en: "Barbell Bench Press", primarios: ["pecho"], secundarios: ["tríceps"],
      material: "barra", categoria: "fuerza", nivel: "principiante", mecanica: "compuesto", casa: false, instrucciones: ["Túmbate."], imagenes: ["Press_Banca/0.jpg"] },
    { id: "Flexiones", nombre: "Flexiones", nombre_en: "Pushups", primarios: ["pecho"], secundarios: [], material: "peso corporal",
      categoria: "fuerza", nivel: "principiante", mecanica: "compuesto", casa: true, instrucciones: ["Apoya las manos."], imagenes: [] },
  ]));
  const db = abrirBase(":memory:");
  const api = crearApi(db, null, crearEntreno(db, dir, dir));
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, fn) { if (ev === "data" && cuerpo) fn(JSON.stringify(cuerpo)); if (ev === "end") fn(); } };
    const res = { writeHead(c) { this.c = c; return this; }, end(d) { ok({ codigo: this.c, datos: d ? JSON.parse(d) : null }); } };
    api(req, res);
  });
  return { db, llamar };
}

test("1RM estimado", () => {
  assert.equal(unoRM(100, 1), 100);
  assert.equal(unoRM(100, 10), 133.3);
  assert.equal(unoRM(0, 10), 0);
});

test("biblioteca: búsqueda sin acentos y filtro de casa", async () => {
  const { llamar } = montar();
  let r = await llamar("GET", "/api/ejercicios?q=banca");
  assert.equal(r.datos.total, 1);
  r = await llamar("GET", "/api/ejercicios?lugar=casa");
  assert.deepEqual(r.datos.lista.map((e) => e.id), ["Flexiones"]);
  r = await llamar("GET", "/api/ejercicios?q=PUSHUPS");
  assert.equal(r.datos.total, 1);
});

test("rutina → sesión → récord", async () => {
  const { llamar } = montar();
  const t = await llamar("POST", "/api/entrenos", { nombre: "Torso", lugar: "gimnasio", ejercicios: [{ ejercicio_id: "Press_Banca", series: 2, reps: "8-10", peso: 60 }] });
  assert.equal(t.codigo, 200);
  let s = (await llamar("POST", "/api/sesiones", { entreno_id: t.datos.id })).datos;
  assert.equal(s.bloques[0].series.length, 2);
  assert.equal(s.bloques[0].series[0].peso, 60);
  assert.equal(s.bloques[0].series[0].reps, 8);
  assert.equal((await llamar("POST", "/api/sesiones", {})).codigo, 409); // solo una en curso
  await llamar("PUT", `/api/series/${s.bloques[0].series[0].id}`, { hecha: true });
  let fin = await llamar("POST", `/api/sesiones/${s.id}/terminar`);
  assert.equal(fin.datos.series, 1);
  assert.equal(fin.datos.volumen, 480);
  assert.equal(fin.datos.records.length, 0); // primera vez: sin récord que batir

  // Segunda sesión: hereda el último peso y detecta el récord.
  s = (await llamar("POST", "/api/sesiones", { entreno_id: t.datos.id })).datos;
  assert.equal(s.bloques[0].anterior.length, 1);
  await llamar("PUT", `/api/series/${s.bloques[0].series[0].id}`, { peso: 65, reps: 8, hecha: true });
  fin = await llamar("POST", `/api/sesiones/${s.id}/terminar`);
  assert.equal(fin.datos.records[0].tipo, "1RM estimado");

  const h = await llamar("GET", "/api/sesiones");
  assert.equal(h.datos.sesiones.length, 2);
  assert.equal(h.datos.semana.gimnasio, 1); // mismo día cuenta una vez
});

test("terminar sin series marcadas se rechaza", async () => {
  const { llamar } = montar();
  const s = (await llamar("POST", "/api/sesiones", { lugar: "casa" })).datos;
  await llamar("POST", `/api/sesiones/${s.id}/ejercicios`, { ejercicio_id: "Flexiones" });
  assert.equal((await llamar("POST", `/api/sesiones/${s.id}/terminar`)).codigo, 400);
  assert.equal((await llamar("DELETE", `/api/sesiones/${s.id}`)).codigo, 200);
});

test("imagen: rutas no válidas se rechazan", async () => {
  const { llamar } = montar();
  const x = await llamar("GET", "/api/img/..%2F..%2Fetc%2Fpasswd");
  assert.equal(x.codigo, 400);
});

test("planes: rotan por semanas, dicen qué toca y la progresión sugiere subir", async () => {
  const db = abrirBase(":memory:");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-planes-"));
  fs.writeFileSync(path.join(dir, "ejercicios.json"), JSON.stringify([
    { id: "Barbell_Squat", nombre: "Sentadilla", nombre_en: "Squat", primarios: ["cuádriceps"], secundarios: [], material: "barra", categoria: "fuerza", nivel: "x", mecanica: "x", casa: false, instrucciones: [], imagenes: [] },
  ]));
  const api = crearApi(db, null, crearEntreno(db, dir, dir));
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, fn) { if (ev === "data" && cuerpo) fn(JSON.stringify(cuerpo)); if (ev === "end") fn(); } };
    const res = { writeHead(c) { this.c = c; return this; }, end(d) { ok({ estado: this.c, datos: d ? JSON.parse(d) : null }); } };
    api(req, res);
  });
  const { datos: p } = await llamar("GET", "/api/planes");
  assert.equal(p.planes.length, 4);
  assert.equal(p.planes.filter((x) => x.en_rotacion).length, 2);
  assert.equal(p.planes[0].actual, true);
  assert.equal(p.toca.plan.nombre, "Fuerza por músculos");
  const pierna = p.planes[0].dias.find((d) => d.nombre === "Pierna");
  assert.equal(pierna.ejercicios[0].grupo, "Cuádriceps");
  // La semana siguiente toca el otro plan.
  const { guardarAjuste } = await import("../servidor/db.mjs");
  const { lunes, sumarDias, fechaLocal } = await import("../servidor/hoy.mjs");
  guardarAjuste(db, "rotacion_inicio", sumarDias(lunes(fechaLocal()), -7));
  assert.equal((await llamar("GET", "/api/entreno/toca")).datos.toca.plan.nombre, "Superseries");
  // Apagar un plan lo saca del turno sin borrarlo; encenderlo lo devuelve.
  const sup = p.planes.find((x) => x.nombre === "Superseries");
  await llamar("POST", `/api/planes/${sup.id}/rotacion`, { activo: false });
  assert.equal((await llamar("GET", "/api/entreno/toca")).datos.toca.plan.nombre, "Fuerza por músculos");
  assert.equal((await llamar("GET", "/api/planes")).datos.planes.length, 4);
  await llamar("POST", `/api/planes/${sup.id}/rotacion`, { activo: true });
  guardarAjuste(db, "rotacion_inicio", lunes(fechaLocal()));
  // Sesión de pierna completa: la siguiente vez propone subir.
  let s = (await llamar("POST", "/api/sesiones", { entreno_id: pierna.id })).datos;
  // La primera vez, la sentadilla viene con su peso orientativo.
  assert.equal(s.bloques.find((b) => b.ejercicio_id === "Barbell_Squat").series[0].peso, 70);
  for (const x of s.bloques[0].series) s = (await llamar("PUT", `/api/series/${x.id}`, { peso: 60, reps: 8, hecha: true })).datos;
  await llamar("POST", `/api/sesiones/${s.id}/terminar`);
  const t = (await llamar("GET", "/api/entreno/toca")).datos.toca;
  assert.equal(t.dias.find((d) => d.nombre === "Pierna").hecho, fechaLocal());
  s = (await llamar("POST", "/api/sesiones", { entreno_id: pierna.id })).datos;
  assert.equal(s.bloques[0].sugerencia.tipo, "subir");
  assert.equal(s.bloques[0].series[0].peso, 62.5);
});

test("semana de descarga: menos peso y una serie menos", async () => {
  const { abrirBase, sembrar } = await import("../servidor/db.mjs");
  const { crearApi } = await import("../servidor/api.mjs");
  const { crearEntreno } = await import("../servidor/entreno.mjs");
  const fs = await import("node:fs"); const os = await import("node:os"); const path = await import("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-descarga-"));
  const db = abrirBase(path.join(dir, "aurelia.db")); sembrar(db);
  const entreno = crearEntreno(db, dir, dir);
  // Una sesión terminada hace 3 semanas: esta es la 4.ª, la de descarga si va cada 4.
  db.prepare("INSERT INTO sesiones (nombre, inicio, fin) VALUES ('x', datetime('now','localtime','-21 days'), datetime('now','localtime','-21 days','+1 hour'))").run();
  const api = crearApi(db, null, entreno);
  const llamar = async (metodo, ruta, cuerpo) => {
    const { Readable } = await import("node:stream");
    const req = Readable.from(cuerpo ? [JSON.stringify(cuerpo)] : []); req.method = metodo; req.url = ruta; req.headers = { "content-type": "application/json", host: "x" };
    let out = ""; const res = { writeHead() { return res; }, setHeader() {}, end(d) { out = d; } };
    await api(req, res); return JSON.parse(out);
  };
  await llamar("PUT", "/api/progresion", { activa: true, incremento: 2.5, semanas: 4, descarga: 4 });
  const q = entreno.queToca();
  const s = await llamar("POST", "/api/sesiones", { entreno_id: q.toca.id });
  assert.equal(s.descarga, true);
  const ej = db.prepare("SELECT e.series FROM entreno_ejercicios e WHERE e.entreno_id = ? ORDER BY e.orden LIMIT 1").get(q.toca.id);
  if (ej) assert.equal(s.bloques[0].series.length, Math.max(2, ej.series - 1));
});
