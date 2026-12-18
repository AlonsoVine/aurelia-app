// El servidor de Aurelia, dentro del service worker del móvil. Mismos módulos que la versión con servidor;
// cambian el almacén (SQLite en WebAssembly + IndexedDB), la IA (tu clave) y los avisos (solo con la app abierta).
import initSqlJs from "sql.js/dist/sql-wasm.js";
import { cargarSqlite, guardarBase } from "./shims/sqlite.js";
import { cargarArchivos, ponerArchivo, guardarPendientes } from "./shims/fs.js";
import { cargarClave, ponerClave, modoIA } from "./vision.js";
import { abrirBase, sembrar } from "../servidor/db.mjs";
import { crearApi, ErrorUso } from "../servidor/api.mjs";
import { crearAvisos } from "../servidor/avisos.mjs";
import { crearEntreno } from "../servidor/entreno.mjs";
import { crearPlatos } from "../servidor/platos.mjs";
import { crearNutricion } from "../servidor/nutricion.mjs";
import { crearProgreso } from "../servidor/progreso.mjs";
import { crearConexiones } from "../servidor/conexiones.mjs";
import { crearDominadas } from "../servidor/dominadas.mjs";
import { crearSueno } from "../servidor/sueno.mjs";
import { crearPlanificador } from "../servidor/planificador.mjs";

const DATOS = "/datos";
const IMG_ORIGEN = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";
const SIN_PUSH = "En Aurelia de bolsillo los avisos llegan con la app abierta. Para avisos con la app cerrada, usa la versión con servidor.";

let listo = null;
export function iniciar(base) {
  return (listo ??= (async () => {
    await Promise.all([cargarSqlite(initSqlJs, `${base}sql-wasm.wasm`), cargarArchivos(), cargarClave()]);
    // La biblioteca de ejercicios viene con la app (solo lectura). Su fecha es la de la versión publicada.
    const r = await fetch(`${base}ejercicios.json`);
    if (!r.ok) throw new Error("No encuentro la biblioteca de ejercicios");
    ponerArchivo("/datos-base/ejercicios.json", await r.text(), Number(__VERSION__));

    const db = abrirBase(`${DATOS}/aurelia.db`);
    sembrar(db);
    const avisos = crearAvisos(db, DATOS); // sin arrancar(): no hay reloj de avisos push
    const entreno = crearEntreno(db, DATOS, "/datos-base");
    avisos.ponEntreno(() => entreno.queToca());
    const nutricion = crearNutricion(db, DATOS);
    avisos.ponComida((fecha) => nutricion.dia(fecha));
    const progreso = crearProgreso(db, { nutricion, dirDatos: DATOS });
    avisos.ponInforme(() => progreso.informeSemanal());
    const sueno = crearSueno(db);
    const conexiones = crearConexiones(db, { nutricion, progreso, sueno, dirBrian: null, dirDatos: DATOS }); // sin arrancar(): sin copias en disco
    const platos = crearPlatos(db, { nutricion });
    const dominadas = crearDominadas(db);

    // Rutas propias de la versión de bolsillo; van antes que las normales.
    const propias = [
      ["GET", /^\/api\/comida\/ia$/, () => ({ modo: modoIA(), clave: true })],
      ["PUT", /^\/api\/comida\/ia\/clave$/, async (req, url, b) => { try { return await ponerClave(b?.clave); } catch (e) { throw new ErrorUso(e.message); } }],
      ["GET", /^\/api\/push\/clave$/, () => { throw new ErrorUso(SIN_PUSH, 501); }],
      ["POST", /^\/api\/push\/(suscribir|probar)$/, () => { throw new ErrorUso(SIN_PUSH, 501); }],
      ["GET", /^\/api\/bolsillo$/, () => ({ bolsillo: true, version: __VERSION__ })],
    ];
    const api = crearApi(db, avisos, [...crearPlanificador(db, entreno), ...entreno, ...nutricion.rutas, ...platos, ...progreso.rutas, ...conexiones.rutas, ...dominadas.rutas, ...sueno.rutas]);
    return { api, propias };
  })().catch((e) => { listo = null; throw e; }));
}

// Petición y respuesta con la forma que espera el servidor de Node.
function peticion(url, metodo, cuerpo) {
  const oyentes = {};
  const req = {
    url, method: metodo, headers: { host: "localhost" },
    on(ev, fn) { (oyentes[ev] ??= []).push(fn); return req; },
    destroy() {},
  };
  setTimeout(() => {
    if (cuerpo) for (const f of oyentes.data || []) f(cuerpo);
    for (const f of oyentes.end || []) f();
  }, 0);
  return req;
}
function respuesta() {
  let fin;
  const promesa = new Promise((ok) => { fin = ok; });
  const r = {
    estado: 200, cabeceras: {}, trozos: [], headersSent: false,
    writeHead(c, h = {}) { r.estado = c; Object.assign(r.cabeceras, h); r.headersSent = true; return r; },
    setHeader(k, v) { r.cabeceras[k] = v; },
    write(t) { r.trozos.push(t); return true; },
    end(t) { if (t != null) r.trozos.push(t); fin(); return r; },
  };
  return { r, promesa };
}

export async function atender(request, base) {
  const url = new URL(request.url);
  const ruta = url.pathname.slice(base.length - 1) + url.search; // /app/api/x → /api/x
  // Imágenes de la biblioteca: directas de su repositorio público, con caché del navegador.
  const img = ruta.match(/^\/api\/img\/(.+)$/);
  if (img) {
    const cache = await caches.open("aurelia-ejercicios");
    const destino = IMG_ORIGEN + img[1];
    const guardada = await cache.match(destino);
    if (guardada) return guardada;
    const r = await fetch(destino);
    if (r.ok) cache.put(destino, r.clone());
    return r;
  }
  try {
    const { api, propias } = await iniciar(base);
    const cuerpo = ["GET", "HEAD"].includes(request.method) ? null : await request.text();
    const camino = ruta.split("?")[0];
    for (const [metodo, patron, fn] of propias) {
      if (metodo !== request.method || !patron.test(camino)) continue;
      try {
        const datos = await fn(null, url, cuerpo ? JSON.parse(cuerpo) : null);
        return new Response(JSON.stringify(datos), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { status: e.codigo || 500, headers: { "content-type": "application/json; charset=utf-8" } });
      }
    }
    const { r, promesa } = respuesta();
    await api(peticion(ruta, request.method, cuerpo), r);
    await promesa;
    // Nada se responde hasta que lo escrito está guardado en el móvil.
    await guardarBase();
    await guardarPendientes();
    const datos = r.trozos.length === 1 ? r.trozos[0] : new Blob(r.trozos.map((t) => (typeof t === "string" ? t : new Uint8Array(t))));
    return new Response(r.estado === 204 || r.estado === 304 ? null : datos, { status: r.estado, headers: r.cabeceras });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: `Aurelia no ha podido arrancar en este navegador: ${e.message}` }),
      { status: 500, headers: { "content-type": "application/json; charset=utf-8" } });
  }
}
