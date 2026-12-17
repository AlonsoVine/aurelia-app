import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase, sembrar } from "../servidor/db.mjs";
import { crearAvisos } from "../servidor/avisos.mjs";
import { fechaLocal } from "../servidor/hoy.mjs";

test("resumen de la noche: lo que falta, proteína y hora configurable", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-avisos-"));
  const db = abrirBase(path.join(dir, "aurelia.db"));
  sembrar(db);
  const avisos = crearAvisos(db, dir);
  avisos.ponComida(() => ({ items: [{ id: 1 }], totales: { kcal: 1800, proteinas: 150 }, objetivos: { kcal: 2520, proteinas: 197 } }));

  assert.deepEqual(avisos.resumenNoche(), { activo: true, hora: "22:30" });
  const r = avisos.textoResumen(fechaLocal());
  assert.equal(r.titulo, "Antes de dormir");
  assert.match(r.cuerpo, /Te falta: /);
  assert.match(r.cuerpo, /Proteína: te faltan 47 g · quedan 720 kcal\./);

  // Marcados todos los hábitos de hoy, el título cambia.
  const hoy = fechaLocal();
  for (const h of db.prepare("SELECT id, meta FROM habitos WHERE activo = 1").all())
    db.prepare("INSERT INTO registros (habito_id, fecha, cantidad) VALUES (?, ?, ?)").run(h.id, hoy, h.meta || 1);
  assert.equal(avisos.textoResumen(hoy).titulo, "Día completo");

  assert.deepEqual(avisos.guardarResumenNoche({ activo: true, hora: "22:15" }), { activo: true, hora: "22:15" });
  assert.equal(avisos.resumenNoche().hora, "22:15");
  assert.equal(avisos.guardarResumenNoche({ activo: false, hora: "nada" }).hora, "22:30");
});

test("avisos con «Hecho» y aviso de entreno", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-avisos-"));
  const db = abrirBase(path.join(dir, "aurelia.db"));
  sembrar(db);
  const avisos = crearAvisos(db, dir);
  const h = db.prepare("SELECT * FROM habitos WHERE activo = 1 AND rutina_id IS NULL AND meta IS NULL AND hora_aviso IS NOT NULL LIMIT 1").get();
  const [hh, mm] = h.hora_aviso.split(":").map(Number);
  const ahora = new Date(); ahora.setHours(hh, mm, 0, 0);
  const a = avisos.pendientesALaHora(ahora).find((x) => x.clave.startsWith(`habito:${h.id}:`));
  assert.deepEqual(a.aviso.marcar, [{ habito_id: h.id, cantidad: 1 }]);

  avisos.ponEntreno(() => ({ plan: { nombre: "Fuerza" }, dias: [{ hecho: "x" }, {}, {}], toca: { id: 7, nombre: "Pierna", minutos: 60 }, hoy_hecho: null }));
  const e = avisos.textoEntreno();
  assert.equal(e.titulo, "Hoy toca Pierna");
  assert.equal(e.empezar, 7);
  assert.match(e.cuerpo, /día 2 de 3/);
  avisos.ponEntreno(() => ({ toca: { id: 7 }, hoy_hecho: { nombre: "Pierna" }, dias: [] }));
  assert.equal(avisos.textoEntreno(), null);
  assert.deepEqual(avisos.guardarAvisoEntreno({ activo: true, hora: "19:00", dias: [5, 1, 1, 9] }), { activo: true, hora: "19:00", dias: [1, 5] });
});
