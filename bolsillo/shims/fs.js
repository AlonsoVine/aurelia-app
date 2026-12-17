// node:fs en el navegador: archivos en memoria que se guardan en IndexedDB (fotos de comida y de progreso…).
// Lo que se escribe queda «pendiente» y el service worker lo guarda antes de responder.
import * as idb from "./idb.js";

const archivos = new Map(); // ruta → { datos: Uint8Array | string, mtimeMs, persistir }
const pendientes = new Map(); // ruta → valor | null (borrar)
const limpia = (p) => String(p).replace(/\/+/g, "/").replace(/\/$/, "");

export async function cargarArchivos() {
  for (const [ruta, v] of await idb.todo("archivos")) archivos.set(ruta, { ...v, persistir: true });
}
// Archivos de solo lectura que trae la app (no se guardan en el móvil).
export function ponerArchivo(ruta, datos, mtimeMs) { archivos.set(limpia(ruta), { datos, mtimeMs, persistir: false }); }
export async function guardarPendientes() {
  if (!pendientes.size) return;
  const lista = [...pendientes]; pendientes.clear();
  for (const [ruta, v] of lista) v ? await idb.guardar("archivos", ruta, v) : await idb.borrar("archivos", ruta);
}

const aBytes = (d) => (typeof d === "string" ? new TextEncoder().encode(d) : d instanceof Uint8Array ? d : new Uint8Array(d));
const esDir = (p) => { const pre = limpia(p) + "/"; for (const k of archivos.keys()) if (k.startsWith(pre)) return true; return false; };

export function existsSync(p) { const r = limpia(p); return archivos.has(r) || esDir(r); }
export function mkdirSync() {}
export function writeFileSync(p, datos) {
  const r = limpia(p);
  const v = { datos: typeof datos === "string" ? datos : new Uint8Array(aBytes(datos)), mtimeMs: Date.now() };
  archivos.set(r, { ...v, persistir: true });
  pendientes.set(r, v);
}
export function readFileSync(p, opciones) {
  const a = archivos.get(limpia(p));
  if (!a) { const e = new Error(`ENOENT: ${p}`); e.code = "ENOENT"; throw e; }
  const enc = typeof opciones === "string" ? opciones : opciones?.encoding;
  if (enc) return typeof a.datos === "string" ? a.datos : new TextDecoder().decode(a.datos);
  return globalThis.Buffer.from(aBytes(a.datos));
}
export function rmSync(p, { force } = {}) {
  const r = limpia(p);
  if (!archivos.has(r) && !force) { const e = new Error(`ENOENT: ${p}`); e.code = "ENOENT"; throw e; }
  for (const k of [...archivos.keys()]) if (k === r || k.startsWith(r + "/")) { const a = archivos.get(k); archivos.delete(k); if (a.persistir) pendientes.set(k, null); }
}
export function statSync(p) {
  const a = archivos.get(limpia(p));
  if (!a && !esDir(p)) { const e = new Error(`ENOENT: ${p}`); e.code = "ENOENT"; throw e; }
  return { isDirectory: () => !a, isFile: () => !!a, size: a ? aBytes(a.datos).length : 0, mtimeMs: a?.mtimeMs || 0, mtime: new Date(a?.mtimeMs || 0) };
}
export function readdirSync(p) {
  const pre = limpia(p) + "/";
  return [...new Set([...archivos.keys()].filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length).split("/")[0]))];
}
export function createReadStream(p) {
  const datos = readFileSync(p);
  return { pipe(res) { res.end(datos); return res; }, on() { return this; } };
}
export default { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync, statSync, readdirSync, createReadStream };
