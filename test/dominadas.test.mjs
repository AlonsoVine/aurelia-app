import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "../servidor/db.mjs";
import { crearDominadas } from "../servidor/dominadas.mjs";
import { crearAvisos } from "../servidor/avisos.mjs";
import { fechaLocal, sumarDias } from "../servidor/hoy.mjs";

test("dominadas: series que suman, mínimo diario, racha y quitar", () => {
  const db = abrirBase(":memory:");
  const dom = crearDominadas(db);
  const hoy = fechaLocal();
  assert.deepEqual(dom.dia(), { fecha: hoy, meta: 40, activo: true, rapidas: [10, 15], series: [], total: 0, hecho: false, racha: 0 });

  // Ayer y anteayer, 40 o más: racha de 2 que hoy aún no rompe.
  for (const [f, reps] of [[sumarDias(hoy, -1), 20], [sumarDias(hoy, -1), 20], [sumarDias(hoy, -2), 45], [sumarDias(hoy, -4), 40]])
    dom.rutas.find((r) => r[0] === "POST")[2](null, null, { fecha: f, reps });
  assert.equal(dom.dia().racha, 2);

  let d;
  for (const reps of [15, 15]) d = dom.rutas.find((r) => r[0] === "POST")[2](null, null, { reps });
  assert.equal(d.total, 30);
  assert.equal(d.hecho, false);
  d = dom.rutas.find((r) => r[0] === "POST")[2](null, null, { reps: 10 });
  assert.deepEqual([d.total, d.hecho, d.racha, d.series.length], [40, true, 3, 3]);
  assert.equal(dom.diasCumplidos(), 4);

  d = dom.rutas.find((r) => r[0] === "DELETE")[2](null, null, null, [, String(d.series[0].id)]);
  assert.equal(d.total, 25);
  assert.throws(() => dom.rutas.find((r) => r[0] === "POST")[2](null, null, { reps: 0 }), /cuántas dominadas/);
  assert.throws(() => dom.rutas.find((r) => r[0] === "POST")[2](null, null, { reps: 10, fecha: sumarDias(hoy, 1) }), /Fecha/);

  const put = dom.rutas.find((r) => r[0] === "PUT")[2];
  assert.deepEqual(put(null, null, { meta: 25, rapidas: [15, 8, 15] }), { activo: true, meta: 25, rapidas: [8, 15] });
  d = dom.dia();
  assert.deepEqual([d.meta, d.hecho, d.rapidas], [25, true, [8, 15]]);
  assert.throws(() => put(null, null, { meta: 25, rapidas: [] }), /series rápidas/);
  assert.equal(put(null, null, { meta: 40, rapidas: [10], activo: false }).activo, false);
});

test("aviso de pesarse: al mes de la última pesada, cada día hasta pesarte", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-peso-"));
  const db = abrirBase(path.join(dir, "aurelia.db"));
  const avisos = crearAvisos(db, dir);
  const hoy = fechaLocal();
  assert.equal(avisos.textoPeso(hoy), null); // sin tabla de pesos (sin módulo de progreso), nada
  db.exec("CREATE TABLE pesos (fecha TEXT PRIMARY KEY, kg REAL)");
  assert.match(avisos.textoPeso(hoy).cuerpo, /primer peso/);
  db.prepare("INSERT INTO pesos VALUES (?, ?)").run(sumarDias(hoy, -12), 84);
  assert.equal(avisos.textoPeso(hoy), null);
  db.prepare("UPDATE pesos SET fecha = ?").run(sumarDias(hoy, -33));
  const a = avisos.textoPeso(hoy);
  assert.equal(a.titulo, "Hoy te toca pesarte");
  assert.match(a.cuerpo, /hace 33 días/);
  // Cada 60 días: a los 33 aún no toca.
  assert.deepEqual(avisos.guardarAvisoPeso({ cada: 60, aviso: true, hora: "08:15" }), { cada: 60, aviso: true, hora: "08:15" });
  assert.equal(avisos.textoPeso(hoy), null);
});
