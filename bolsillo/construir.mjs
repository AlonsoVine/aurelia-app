// Construye Aurelia de bolsillo en ../dist-bolsillo (se publica en aurelia.alonsovine.com/app/).
//   1. La web de siempre (web/src) con base /app/ y arranque que espera al service worker.
//   2. El service worker con el servidor de Aurelia dentro (servidor/*.mjs con adaptadores para el navegador).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import react from "@vitejs/plugin-react";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..");
const BASE = process.env.BOLSILLO_BASE || "/app/";
const SALIDA = path.join(RAIZ, "dist-bolsillo");
const VERSION = String(Date.now());
const shim = (f) => path.join(AQUI, "shims", f);

// Archivos públicos: los de la app menos su service worker; el manifiesto apunta a /app/.
const PUBLICO = path.join(AQUI, ".publico");
fs.rmSync(PUBLICO, { recursive: true, force: true });
fs.cpSync(path.join(RAIZ, "web", "public"), PUBLICO, { recursive: true, filter: (p) => path.basename(p) !== "sw.js" });
const manifiesto = JSON.parse(fs.readFileSync(path.join(PUBLICO, "manifest.webmanifest"), "utf8"));
manifiesto.id = BASE; manifiesto.start_url = BASE; manifiesto.scope = BASE;
manifiesto.icons = manifiesto.icons.map((i) => ({ ...i, src: BASE + i.src.replace(/^\//, "") }));
fs.writeFileSync(path.join(PUBLICO, "manifest.webmanifest"), JSON.stringify(manifiesto, null, 2));
fs.copyFileSync(path.join(AQUI, "node_modules", "sql.js", "dist", "sql-wasm.wasm"), path.join(PUBLICO, "sql-wasm.wasm"));
fs.copyFileSync(path.join(RAIZ, "datos-base", "ejercicios.json"), path.join(PUBLICO, "ejercicios.json"));

// Cambios a la web solo en esta construcción: rutas bajo /app/ y arranque con el service worker.
const adaptarWeb = {
  name: "aurelia-bolsillo-web",
  enforce: "pre",
  transform(codigo, id) {
    if (!id.startsWith(path.join(RAIZ, "web", "src"))) return null;
    let c = codigo.replaceAll("`/api/", `\`${BASE}api/`).replaceAll('"/api/', `"${BASE}api/`).replaceAll('"/icono.svg"', `"${BASE}icono.svg"`);
    if (id.endsWith("main.jsx")) {
      const registro = 'if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});';
      const pintar = 'createRoot(document.getElementById("raiz")).render(<StrictMode><App /></StrictMode>);';
      if (!c.includes(registro) || !c.includes(pintar)) throw new Error("main.jsx ha cambiado: revisa bolsillo/construir.mjs");
      c = `import { prepararBolsillo } from ${JSON.stringify(path.join(AQUI, "arranque.js"))};\n` + c
        .replace(registro, "")
        .replace(pintar, `prepararBolsillo().then(() => ${pintar.replace(/;$/, "")}).catch(() => {});`)
        .replaceAll("`/${location.hash}`", `\`${BASE}\${location.hash}\``);
    }
    return c;
  },
};

await build({
  configFile: false,
  root: path.join(RAIZ, "web"),
  base: BASE,
  publicDir: PUBLICO,
  plugins: [adaptarWeb, react()],
  logLevel: "warn",
  build: { outDir: SALIDA, emptyOutDir: true },
});

const precarga = [];
(function listar(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listar(p); else precarga.push(path.relative(SALIDA, p).split(path.sep).join("/"));
  }
})(SALIDA);

await build({
  configFile: false,
  root: AQUI,
  logLevel: "warn",
  define: { __VERSION__: JSON.stringify(VERSION), __PRECARGA__: JSON.stringify(precarga.filter((f) => f !== "index.html")) },
  resolve: {
    alias: [
      { find: /^node:sqlite$/, replacement: shim("sqlite.js") },
      { find: /^(node:)?fs$/, replacement: shim("fs.js") },
      { find: /^(node:)?path$/, replacement: path.join(AQUI, "node_modules", "path-browserify", "index.js") },
      { find: /^(node:)?crypto$/, replacement: shim("crypto.js") },
      { find: /^(node:)?(child_process|os|util|url|http)$/, replacement: shim("vacio.js") },
      { find: /^web-push$/, replacement: shim("vacio.js") },
      { find: /^\.\/vision\.mjs$/, replacement: path.join(AQUI, "vision.js") },
    ],
  },
  build: {
    outDir: SALIDA,
    emptyOutDir: false,
    target: "es2022",
    lib: { entry: path.join(AQUI, "sw.js"), formats: ["iife"], name: "aureliaSW", fileName: () => "sw.js" },
  },
});
fs.rmSync(PUBLICO, { recursive: true, force: true });
console.log(`Aurelia de bolsillo lista en ${path.relative(RAIZ, SALIDA)}/ (base ${BASE}, ${precarga.length} archivos).`);
