// Otra igual, guardar en Mis platos lo apuntado, lo último apuntado y platos descritos con texto.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase, sembrar } from "../servidor/db.mjs";
import { crearApi } from "../servidor/api.mjs";
import { crearNutricion } from "../servidor/nutricion.mjs";
import { crearPlatos } from "../servidor/platos.mjs";
import { fechaLocal } from "../servidor/hoy.mjs";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const CERVEZA = { nombre: "Cerveza Águila", gramos: 330, kcal: 148, proteinas: 1.5, hidratos: 11, azucares: 0, grasas: 0, saturadas: 0, fibra: 0, sal: 0, confianza: "alta" };

function montar({ sinFoto = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurelia-test-"));
  const db = abrirBase(":memory:");
  sembrar(db);
  const pedidas = [], urls = [];
  const describir = async (d, op) => (pedidas.push({ d, ...op }), { tipo: "producto", busqueda: "cerveza Águila", alimentos: [CERVEZA], nota: null });
  const fuera = async (url) => {
    urls.push(url);
    if (sinFoto) return { ok: false, json: async () => ({}) };
    if (url.includes("openfoodfacts.org/cgi")) return { ok: true, json: async () => ({ products: [{ image_front_url: "https://images.openfoodfacts.org/a.png" }] }) };
    if (url.includes("wikipedia.org/w/api.php")) return { ok: true, json: async () => ({ query: { pages: { 1: { index: 1, thumbnail: { source: "https://upload.wikimedia.org/c.jpg" } } } } }) };
    if (url.endsWith("a.png")) return { ok: true, arrayBuffer: async () => new Uint8Array([0x89, 0x50]).buffer };
    return { ok: true, arrayBuffer: async () => JPEG.buffer.slice(JPEG.byteOffset, JPEG.byteOffset + JPEG.length) };
  };
  const nutricion = crearNutricion(db, dir, { analizarImagen: async () => ({}), analizarDescripcion: describir, buscarFuera: fuera });
  const api = crearApi(db, null, [...nutricion.rutas, ...crearPlatos(db, { nutricion })]);
  const llamar = (method, url, cuerpo) => new Promise((ok) => {
    const req = { method, url, on(ev, fn) { if (ev === "data" && cuerpo) fn(JSON.stringify(cuerpo)); if (ev === "end") fn(); } };
    const res = { writeHead(c) { this.c = c; return this; }, end(d) { ok({ codigo: this.c, datos: d ? JSON.parse(d) : null }); } };
    api(req, res);
  });
  return { db, llamar, dir, pedidas, urls };
}

test("añadir otra igual y guardarla en Mis platos", async () => {
  const { llamar } = montar();
  const hoy = fechaLocal();
  let r = await llamar("POST", "/api/comida/lote", { fecha: hoy, comida: "picoteo", items: [CERVEZA] });
  const id = r.datos.items[0].id;
  // «Otra»: la misma fila pasa a dos raciones, no se duplica.
  r = await llamar("POST", `/api/comida/registro/${id}/repetir`, {});
  assert.equal(r.codigo, 200);
  let pic = r.datos.items.filter((x) => x.comida === "picoteo");
  assert.deepEqual(pic.map((x) => [x.raciones, x.gramos, x.kcal, x.unidad_g]), [[2, 660, 296, 330]]);
  // Y otra vez «otra»: una ración más (330 g), no lo que ya llevaba la fila.
  r = await llamar("POST", `/api/comida/registro/${id}/repetir`, {});
  pic = r.datos.items.filter((x) => x.comida === "picoteo");
  assert.deepEqual(pic.map((x) => [x.raciones, x.kcal]), [[3, 444]]);
  // Raciones a mano y con + / −.
  r = await llamar("PUT", `/api/comida/registro/${id}/raciones`, { raciones: 1.5 });
  assert.deepEqual(r.datos.items.filter((x) => x.comida === "picoteo").map((x) => [x.raciones, x.gramos, x.kcal]), [[1.5, 495, 222]]);
  r = await llamar("PUT", `/api/comida/registro/${id}/raciones`, { sumar: 1 });
  assert.equal(r.datos.items.find((x) => x.id === id).raciones, 2.5);
  r = await llamar("PUT", `/api/comida/registro/${id}/raciones`, { sumar: -1 });
  assert.equal(r.datos.items.find((x) => x.id === id).raciones, 1.5);
  assert.equal((await llamar("PUT", `/api/comida/registro/${id}/raciones`, { raciones: 0 })).codigo, 400);
  r = await llamar("PUT", `/api/comida/registro/${id}/raciones`, { raciones: 2 });
  r = await llamar("POST", `/api/comida/registro/${id}/repetir`, { gramos: 165, comida: "cena" });
  const media = r.datos.items.find((x) => x.comida === "cena");
  assert.equal(media.gramos, 165);
  assert.equal(media.kcal, 74);
  assert.equal((await llamar("POST", "/api/comida/registro/999/repetir", {})).codigo, 404);

  r = await llamar("POST", `/api/platos/desde-registro/${id}`, {});
  assert.equal(r.codigo, 200);
  assert.equal(r.datos.nombre, "Cerveza Águila");
  assert.equal(r.datos.comida, "picoteo");
  assert.equal(r.datos.racion.kcal, 148);
  const otra = await llamar("POST", `/api/platos/desde-registro/${id}`, {});
  assert.equal(otra.datos.id, r.datos.id, "no se duplica");
  const lista = await llamar("GET", "/api/platos?comida=desayuno");
  assert.ok(lista.datos.lista.some((p) => p.nombre === "Cerveza Águila"), "sale en cualquier comida");
});

test("lo último apuntado: uno por nombre, lo más nuevo primero", async () => {
  const { llamar } = montar();
  const hoy = fechaLocal();
  await llamar("POST", "/api/comida/lote", { fecha: hoy, comida: "picoteo", items: [CERVEZA] });
  await llamar("POST", "/api/comida/lote", { fecha: hoy, comida: "cena", items: [{ ...CERVEZA, nombre: "Lentejas", gramos: 300, kcal: 350 }] });
  await llamar("POST", "/api/comida/lote", { fecha: hoy, comida: "picoteo", items: [{ ...CERVEZA, gramos: 200 }] });
  const r = await llamar("GET", "/api/comida/recientes");
  assert.deepEqual(r.datos.lista.map((x) => [x.nombre, x.gramos]), [["Cerveza Águila", 200], ["Lentejas", 300]]);
});

test("plato descrito con texto: análisis, foto en JPEG y corrección", async () => {
  const { llamar, dir, pedidas, urls } = montar();
  let r = await llamar("POST", "/api/comida/analizar", { descripcion: "Un tercio de Águila" });
  assert.equal(r.codigo, 200);
  assert.equal(r.datos.alimentos[0].nombre, "Cerveza Águila");
  assert.match(r.datos.foto, /^\d{4}-\d{2}\/[\w-]+\.jpg$/);
  assert.ok(fs.existsSync(path.join(dir, "fotos", r.datos.foto)));
  assert.ok(urls.some((u) => u.includes("openfoodfacts")), "un producto se busca antes en Open Food Facts");
  assert.ok(urls.some((u) => u.endsWith("c.jpg")), "el PNG se salta y se usa el JPEG");
  const foto = r.datos.foto;
  r = await llamar("POST", "/api/comida/analizar", { descripcion: "Un tercio de Águila", foto, correccion: "Era una jarra de medio litro", anterior: { alimentos: r.datos.alimentos } });
  assert.equal(r.datos.foto, foto, "la corrección conserva la foto");
  assert.equal(pedidas[1].correccion, "Era una jarra de medio litro");
  assert.equal(pedidas[1].anterior.alimentos[0].gramos, 330);
  assert.equal((await llamar("POST", "/api/comida/analizar", { descripcion: "" })).codigo, 400);
});

test("plato descrito sin foto encontrada sigue valiendo", async () => {
  const { llamar } = montar({ sinFoto: true });
  const r = await llamar("POST", "/api/comida/analizar", { descripcion: "Lentejas con chorizo" });
  assert.equal(r.codigo, 200);
  assert.equal(r.datos.foto, null);
});

test("raciones: lo mismo con la misma ración se suma; corregir con una ración redefine la ración", async () => {
  const { llamar } = montar();
  const hoy = fechaLocal();
  const a = (await llamar("POST", "/api/alimentos", { nombre: "Biscotes", kcal: 400, proteinas: 11, hidratos: 75, grasas: 6, racion: 20 })).datos;
  let r = await llamar("POST", "/api/comida/registro", { fecha: hoy, comida: "desayuno", alimento_id: a.id, gramos: 20 });
  r = await llamar("POST", "/api/comida/registro", { fecha: hoy, comida: "desayuno", alimento_id: a.id, gramos: 20 });
  let des = r.datos.items.filter((x) => x.comida === "desayuno");
  assert.deepEqual(des.map((x) => [x.raciones, x.gramos, x.kcal]), [[2, 40, 160]]);
  // Con otra cantidad es otra ración: va aparte. En otra comida, también.
  r = await llamar("POST", "/api/comida/registro", { fecha: hoy, comida: "desayuno", alimento_id: a.id, gramos: 30 });
  r = await llamar("POST", "/api/comida/registro", { fecha: hoy, comida: "merienda", alimento_id: a.id, gramos: 20 });
  assert.equal(r.datos.items.filter((x) => x.comida === "desayuno").length, 2);
  assert.equal(r.datos.items.filter((x) => x.comida === "merienda").length, 1);
  // Corregir los gramos con una sola ración cambia la ración; con varias, cambian las raciones.
  const suelta = r.datos.items.find((x) => x.comida === "merienda");
  r = await llamar("PUT", `/api/comida/registro/${suelta.id}`, { gramos: 25 });
  assert.deepEqual(((x) => [x.raciones, x.unidad_g])(r.datos.items.find((x) => x.id === suelta.id)), [1, 25]);
  const doble = des[0];
  r = await llamar("PUT", `/api/comida/registro/${doble.id}`, { gramos: 60 });
  assert.deepEqual(((x) => [x.raciones, x.unidad_g])(r.datos.items.find((x) => x.id === doble.id)), [3, 20]);
});
