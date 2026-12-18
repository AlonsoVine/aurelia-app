// Servidor de Aurelia: API + estáticos de web/dist. Solo escucha en 127.0.0.1; fuera se entra por Tailscale.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrirBase, sembrar } from "./db.mjs";
import { crearApi } from "./api.mjs";
import { crearAvisos } from "./avisos.mjs";
import { crearEntreno } from "./entreno.mjs";
import { crearPlanificador } from "./planificador.mjs";
import { crearPlatos } from "./platos.mjs";
import { crearNutricion } from "./nutricion.mjs";
import { crearProgreso } from "./progreso.mjs";
import { crearConexiones } from "./conexiones.mjs";
import { crearDominadas } from "./dominadas.mjs";
import { crearSueno } from "./sueno.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATOS = process.env.AURELIA_DATOS || path.join(RAIZ, "datos");
const DIST = path.join(RAIZ, "web", "dist");
const PUERTO = Number(process.env.PORT || 4340);
// En Docker escucha en todas las interfaces del contenedor (el puerto se publica solo en 127.0.0.1 del anfitrión).
const ESCUCHA = process.env.AURELIA_ESCUCHA || "127.0.0.1";
const HOSTS = (process.env.AURELIA_HOSTS || "").split(",").filter(Boolean);

const db = abrirBase(path.join(DATOS, "aurelia.db"));
sembrar(db);
const avisos = crearAvisos(db, DATOS);
avisos.arrancar();
const entreno = crearEntreno(db, DATOS, path.join(RAIZ, "datos-base"));
avisos.ponEntreno(() => entreno.queToca());
const nutricion = crearNutricion(db, DATOS);
avisos.ponComida((fecha) => nutricion.dia(fecha));
const progreso = crearProgreso(db, { nutricion, dirDatos: DATOS });
avisos.ponInforme(() => progreso.informeSemanal());
const sueno = crearSueno(db);
const BRIAN = process.env.AURELIA_BRIAN ?? "";
const conexiones = crearConexiones(db, { nutricion, progreso, sueno, dirBrian: BRIAN || null, dirDatos: DATOS });
conexiones.arrancar();
const platos = crearPlatos(db, { nutricion });
const dominadas = crearDominadas(db);
const api = crearApi(db, avisos, [...crearPlanificador(db, entreno), ...entreno, ...nutricion.rutas, ...platos, ...progreso.rutas, ...conexiones.rutas, ...dominadas.rutas, ...sueno.rutas]);

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".ico": "image/x-icon" };

function hostPermitido(host = "") {
  const h = host.replace(/:\d+$/, "");
  return h === "localhost" || h === "127.0.0.1" || h.endsWith(".ts.net") || HOSTS.includes(h);
}

function servirEstatico(req, res) {
  let url;
  try { url = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
  let archivo = path.join(DIST, path.normalize(url).replace(/^(\.\.[/\\])+/, ""));
  if (!archivo.startsWith(DIST)) { res.writeHead(403).end(); return; }
  if (!fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) archivo = path.join(DIST, "index.html");
  if (!fs.existsSync(archivo)) { res.writeHead(503, { "content-type": "text/plain; charset=utf-8" }).end("Falta compilar la web: npm run build"); return; }
  const ext = path.extname(archivo);
  const inmutable = archivo.includes(`${path.sep}assets${path.sep}`);
  res.writeHead(200, {
    "content-type": TIPOS[ext] || "application/octet-stream",
    "cache-control": inmutable ? "public, max-age=31536000, immutable" : "no-cache",
    "x-content-type-options": "nosniff",
  });
  fs.createReadStream(archivo).pipe(res);
}

function mismoOrigen(req) {
  if (!req.headers.origin) return true;
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

// Cabeceras de seguridad en todas las respuestas: solo recursos propios, sin incrustarse en otras webs.
const SEGURIDAD = {
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "permissions-policy": "geolocation=(), microphone=(), payment=(), usb=(), interest-cohort=()",
  "cross-origin-opener-policy": "same-origin",
};

const servidor = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SEGURIDAD)) res.setHeader(k, v);
  try {
    if (!hostPermitido(req.headers.host)) { res.writeHead(421).end(); return; }
    if (req.url.startsWith("/api/")) {
      // Escrituras solo desde la propia página.
      if (req.method !== "GET" && !mismoOrigen(req)) { res.writeHead(403).end(); return; }
      return await api(req, res);
    }
    servirEstatico(req, res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500).end(); else res.end();
  }
});

servidor.listen(PUERTO, ESCUCHA, () => console.log(`Aurelia en http://${ESCUCHA}:${PUERTO}`));
