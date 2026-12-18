// Plan de entreno por entrevista: validación, ejercicios inexistentes fuera, corrección y guardado apagado o empezado.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase, sembrar } from "../servidor/db.mjs";
import { crearApi } from "../servidor/api.mjs";
import { crearEntreno } from "../servidor/entreno.mjs";
import { crearPlanificador } from "../servidor/planificador.mjs";

function montar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-test-"));
  fs.writeFileSync(path.join(dir, "ejercicios.json"), JSON.stringify([
    { id: "Pushups", nombre: "Flexiones", nombre_en: "Pushups", primarios: ["pecho"], secundarios: [], material: "peso corporal", categoria: "fuerza", nivel: "principiante", mecanica: "compuesto", casa: true, instrucciones: [], imagenes: [] },
    { id: "Barbell_Squat", nombre: "Sentadilla con barra", nombre_en: "Barbell Squat", primarios: ["cuádriceps"], secundarios: [], material: "barra", categoria: "fuerza", nivel: "intermedio", mecanica: "compuesto", casa: false, instrucciones: [], imagenes: [] },
    { id: "Plank", nombre: "Plancha", nombre_en: "Plank", primarios: ["abdominales"], secundarios: [], material: "peso corporal", categoria: "fuerza", nivel: "principiante", mecanica: "aislamiento", casa: true, instrucciones: [], imagenes: [] },
  ]));
  const db = abrirBase(":memory:");
  sembrar(db);
  const entreno = crearEntreno(db, dir, dir);
  db.exec("DELETE FROM entreno_ejercicios; DELETE FROM entrenos; DELETE FROM planes");
  const pedidas = [];
  const respuesta = { nombre: "Fuerza en casa", estilo: "musculos", semanas: 4, descripcion: "Tres días.", nota: "Sube reps cada semana.",
    dias: [{ nombre: "Cuerpo entero", ejercicios: [{ id: "Pushups", series: 3, reps: "10-15", descanso: 60, grupo: "Pecho" }, { id: "No_Existe", series: 3, reps: "10" }, { id: "Plank", series: 3, reps: "40 s", descanso: 45 }] }] };
  const pedirClaude = async (sistema, contenido) => (pedidas.push(contenido[0].text), "```json\n" + JSON.stringify(respuesta) + "\n```");
  const api = crearApi(db, null, [...crearPlanificador(db, entreno, { pedirClaude }), ...entreno]);
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, fn) { if (ev === "data" && cuerpo) fn(JSON.stringify(cuerpo)); if (ev === "end") fn(); } };
    const res = { writeHead(c) { this.c = c; return this; }, end(d) { ok({ codigo: this.c, datos: d ? JSON.parse(d) : null }); } };
    api(req, res);
  });
  return { db, llamar, pedidas };
}

const ENTREVISTA = { objetivo: "fuerza", nivel: "empiezo", dias: 3, minutos: 45, lugar: "casa", limitaciones: "Rodilla derecha operada" };

test("entrevista incompleta: pide lo que falta", async () => {
  const { llamar } = montar();
  const r = await llamar("POST", "/api/planes/generar", { ...ENTREVISTA, minutos: null });
  assert.equal(r.codigo, 400);
  assert.match(r.datos.error, /tiempo/);
});

test("genera un borrador con la biblioteca, sin inventar ejercicios", async () => {
  const { llamar, pedidas } = montar();
  const r = await llamar("POST", "/api/planes/generar", ENTREVISTA);
  assert.equal(r.codigo, 200);
  const ej = r.datos.dias[0].ejercicios;
  assert.deepEqual(ej.map((x) => x.ejercicio_id), ["Pushups", "Plank"]);
  assert.equal(ej[0].nombre, "Flexiones");
  assert.equal(ej[1].reps, "8-12", "reps raras se normalizan");
  assert.match(pedidas[0], /Rodilla derecha operada/);
  assert.match(pedidas[0], /Pushups\|Flexiones/);
  assert.doesNotMatch(pedidas[0], /Barbell_Squat/, "en casa sin material no entra la barra");
  const ultima = await llamar("GET", "/api/planes/entrevista");
  assert.equal(ultima.datos.ultima.limitaciones, "Rodilla derecha operada");

  await llamar("POST", "/api/planes/generar", { ...ENTREVISTA, anterior: r.datos, correccion: "Sin planchas" });
  assert.match(pedidas[1], /Corrección: Sin planchas/);
});

test("guardar el borrador: apagado, o en rotación si se empieza ya", async () => {
  const { llamar } = montar();
  const plan = (await llamar("POST", "/api/planes/generar", ENTREVISTA)).datos;
  let r = await llamar("POST", "/api/planes/borrador", { plan, lugar: "casa" });
  assert.equal(r.codigo, 200);
  let planes = (await llamar("GET", "/api/planes")).datos.planes;
  assert.equal(planes.length, 1);
  assert.equal(planes[0].en_rotacion, 0);
  assert.equal(planes[0].dias[0].ejercicios.length, 2);
  assert.equal(planes[0].dias[0].lugar, "casa");
  r = await llamar("POST", "/api/planes/borrador", { plan, empezar: true });
  planes = (await llamar("GET", "/api/planes")).datos.planes;
  assert.ok(planes.find((p) => p.id === r.datos.id).actual);
});
