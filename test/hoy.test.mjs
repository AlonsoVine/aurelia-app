import { test } from "node:test";
import assert from "node:assert/strict";
import { abrirBase, sembrar } from "../servidor/db.mjs";
import { crearApi } from "../servidor/api.mjs";
import { agruparRegistros, calcularRacha, tocaEl, lunes, sumarDias, fechaLocal, diaDe } from "../servidor/hoy.mjs";

const h = (o) => ({ id: 1, activo: 1, creado: "2026-01-01", dias: null, veces_semana: null, meta: null, ...o });

test("lunes de la semana", () => {
  assert.equal(lunes("2026-12-16"), "2026-12-14"); // miércoles
  assert.equal(lunes("2026-12-20"), "2026-12-14"); // domingo
  assert.equal(lunes("2026-12-14"), "2026-12-14");
});

test("días concretos", () => {
  const x = h({ dias: "[1,3]" }); // lunes y miércoles
  assert.equal(tocaEl(x, "2026-12-16", new Map()), true);
  assert.equal(tocaEl(x, "2026-12-17", new Map()), false);
});

test("veces por semana deja de tocar al cumplirse", () => {
  const x = h({ veces_semana: 2 });
  const regs = agruparRegistros([{ habito_id: 1, fecha: "2026-12-14", cantidad: 1 }, { habito_id: 1, fecha: "2026-12-15", cantidad: 1 }]);
  assert.equal(tocaEl(x, "2026-12-16", regs), false);
  assert.equal(tocaEl(x, "2026-12-15", regs), true); // el día que se hizo sigue contando
});

test("racha: hoy sin terminar no rompe", () => {
  const x = h({});
  const regs = agruparRegistros([
    { habito_id: 1, fecha: "2026-12-13", cantidad: 1 },
    { habito_id: 1, fecha: "2026-12-14", cantidad: 1 },
    { habito_id: 1, fecha: "2026-12-15", cantidad: 1 },
  ]);
  assert.equal(calcularRacha([x], regs, "2026-12-16"), 3);
  regs.get(1).set("2026-12-16", 1);
  assert.equal(calcularRacha([x], regs, "2026-12-16"), 4);
});

test("meta con cantidad", () => {
  const x = h({ meta: 8 });
  const regs = agruparRegistros([{ habito_id: 1, fecha: "2026-12-15", cantidad: 5 }]);
  assert.equal(calcularRacha([x], regs, "2026-12-16"), 0);
});

test("API: marcar un suplemento descuenta existencias y desmarcar las devuelve", async () => {
  const db = abrirBase(":memory:");
  sembrar(db);
  db.exec("UPDATE habitos SET creado = '2026-01-01'");
  const api = crearApi(db, null);
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, fn) { if (ev === "data" && cuerpo) fn(JSON.stringify(cuerpo)); if (ev === "end") fn(); } };
    const res = { writeHead(c) { this.c = c; }, end(d) { ok({ codigo: this.c, datos: JSON.parse(d) }); } };
    api(req, res);
  });
  const hoy = fechaLocal();
  const creatina = db.prepare("SELECT * FROM habitos WHERE nombre = 'Creatina'").get();
  let r = await llamar("POST", "/api/marcar", { habito_id: creatina.id, fecha: hoy, cantidad: 1 });
  assert.equal(r.codigo, 200);
  assert.equal(db.prepare("SELECT existencias FROM habitos WHERE id = ?").get(creatina.id).existencias, 59);
  r = await llamar("POST", "/api/marcar", { habito_id: creatina.id, fecha: hoy, cantidad: 1 });
  assert.equal(db.prepare("SELECT existencias FROM habitos WHERE id = ?").get(creatina.id).existencias, 59);
  r = await llamar("POST", "/api/marcar", { habito_id: creatina.id, fecha: hoy, cantidad: 0 });
  assert.equal(db.prepare("SELECT existencias FROM habitos WHERE id = ?").get(creatina.id).existencias, 60);
  r = await llamar("POST", "/api/marcar", { habito_id: creatina.id, fecha: sumarDias(hoy, 1), cantidad: 1 });
  assert.equal(r.codigo, 400);
  r = await llamar("GET", `/api/hoy?fecha=${hoy}`);
  assert.equal(r.datos.semana.length, 7);
  assert.equal(new Date(`${r.datos.semana[0].fecha}T12:00`).getDay(), 1); // empieza en lunes
  assert.ok(r.datos.semana.some((d) => d.fecha === hoy));
  r = await llamar("POST", "/api/habitos", { nombre: "", tipo: "habito" });
  assert.equal(r.codigo, 400);
});

test("el día termina a las 4:00: de madrugada cuenta el anterior", () => {
  assert.equal(diaDe(new Date("2026-12-17T00:05:00")), "2026-12-16");
  assert.equal(diaDe(new Date("2026-12-17T03:59:00")), "2026-12-16");
  assert.equal(diaDe(new Date("2026-12-17T04:00:00")), "2026-12-17");
  assert.equal(diaDe(new Date("2026-12-17T22:30:00")), "2026-12-17");
  // Con una fecha concreta, fechaLocal da ese día del calendario.
  assert.equal(fechaLocal(new Date("2026-12-17T00:05:00")), "2026-12-17");
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
});
