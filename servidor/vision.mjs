// Análisis de fotos de comida. Tres modos (AURELIA_IA):
//  - «claude»: `claude -p` con tu plan de Claude. Un proceso por foto que se cierra al acabar.
//  - «api»: la API de Claude con ANTHROPIC_API_KEY (para quien no tiene Claude Code). Se carga solo al usarla.
//  - «no»: sin IA; la app sigue entera y la comida se apunta con el buscador, el código de barras o los platos.
// Sin AURELIA_IA («auto»): Claude Code si está instalado, si no la API si hay clave, si no sin IA.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BIN = process.env.CLAUDE_BIN || "claude";
const MODELO = process.env.AURELIA_MODELO_FOTOS || "sonnet";
const MODELO_API = process.env.AURELIA_MODELO_API || "claude-sonnet-5-5";
const CWD = path.join(os.tmpdir(), "aurelia-claude");

let modoCache = null;
function hayClaudeCode() {
  if (process.env.CLAUDE_BIN) return fs.existsSync(process.env.CLAUDE_BIN);
  const r = spawnSync(BIN, ["--version"], { stdio: "ignore", timeout: 15_000 });
  return !r.error && r.status === 0;
}
// Qué modo usa este servidor. Se decide una vez (no lanza nada más después).
export function modoIA() {
  if (modoCache) return modoCache;
  const pedido = String(process.env.AURELIA_IA || "auto").toLowerCase();
  if (["claude", "api", "no"].includes(pedido)) modoCache = pedido;
  // Con Claude Code instalado manda tu plan, salvo que solo haya clave de API (p. ej. la imagen :claude sin token).
  else if (hayClaudeCode() && (process.env.CLAUDE_CODE_OAUTH_TOKEN || !process.env.ANTHROPIC_API_KEY)) modoCache = "claude";
  else if (process.env.ANTHROPIC_API_KEY) modoCache = "api";
  else modoCache = "no";
  return modoCache;
}

export const SISTEMA = `Eres un dietista-nutricionista experto en estimar comida a partir de fotos, con conocimiento de las tablas BEDCA y USDA y de los platos y productos habituales en España.
Te llegan una o varias fotos (hasta cuatro) de la misma comida. Cada una puede ser:
- un plato o una comida: identifica cada alimento por separado, estima su peso en gramos tal como se ve (cocinado, con su aceite y salsas) y calcula su nutrición;
- una etiqueta o tabla nutricional: copia los valores exactos por 100 g (o 100 ml) y el nombre del producto si se ve;
- un producto envasado sin tabla visible: identifícalo y usa sus valores típicos.
Responde SOLO con un objeto JSON, sin texto antes ni después, con esta forma:
{"tipo":"plato"|"etiqueta"|"producto",
 "alimentos":[{"nombre":"Arroz blanco cocido","gramos":180,"kcal":234,"proteinas":4.3,"hidratos":51,"azucares":0.1,"grasas":0.5,"saturadas":0.1,"fibra":0.7,"sal":0.01,"confianza":"alta"|"media"|"baja","nota":"..."}],
 "nota":"Observación breve para el usuario (p. ej. 'Parece frito: he sumado una cucharada de aceite')."}
Reglas: los valores de cada alimento son para los gramos estimados, no por 100 g (salvo tipo "etiqueta", donde gramos = 100 y los valores son por 100 g).
Nombres en español de España, cortos y claros. Si no hay comida en la foto, devuelve {"tipo":"ninguno","alimentos":[],"nota":"No veo comida en la foto."}.
Con varias fotos, júntalas en un solo análisis: el plato dice qué hay y cuánto, y una etiqueta o un envase da los valores exactos de ese ingrediente (p. ej. la ricota de una pasta con ricota). Devuelve el plato desglosado con tipo "plato", usando los valores de la etiqueta para ese ingrediente; no devuelvas la etiqueta aparte. Solo si todas las fotos son de un mismo producto o de su etiqueta, usa tipo "etiqueta" o "producto".
Si el usuario añade un comentario, tenlo en cuenta (cantidades, marca, cómo está cocinado).
Si te llega tu análisis anterior con una corrección del usuario, rehaz el análisis completo aplicando la corrección: el usuario manda sobre lo que se ve en la foto.`;

const NUM = ["gramos", "kcal", "proteinas", "hidratos", "azucares", "grasas", "saturadas", "fibra", "sal"];

export function limpiarResultado(texto) {
  try { return leerResultado(texto); } catch (e) { throw new Error(`No entendí la respuesta de Claude: ${e.message}`); }
}
function leerResultado(texto) {
  const t = String(texto).replace(/```(?:json)?/g, "");
  const ini = t.indexOf("{"), fin = t.lastIndexOf("}");
  if (ini < 0 || fin < ini) throw new Error("La respuesta no trae JSON");
  const r = JSON.parse(t.slice(ini, fin + 1));
  const alimentos = (Array.isArray(r.alimentos) ? r.alimentos : []).slice(0, 20).map((a) => {
    const x = { nombre: String(a.nombre || "Alimento").slice(0, 80), confianza: ["alta", "media", "baja"].includes(a.confianza) ? a.confianza : "media", nota: a.nota ? String(a.nota).slice(0, 160) : null };
    for (const k of NUM) x[k] = Math.max(0, Math.round((Number(a[k]) || 0) * 10) / 10);
    if (!x.gramos) x.gramos = 100;
    return x;
  });
  return { tipo: ["plato", "etiqueta", "producto", "ninguno"].includes(r.tipo) ? r.tipo : "plato", alimentos, nota: r.nota ? String(r.nota).slice(0, 300) : null,
    busqueda: r.busqueda ? String(r.busqueda).slice(0, 60) : null };
}

// Lo que se le pide a Claude: la foto sola, con el comentario o, al reanalizar, con su análisis anterior y la corrección.
export function textoPeticion({ comentario = "", anterior = null, correccion = "", nFotos = 1 } = {}) {
  const partes = [];
  if (nFotos > 1) partes.push(`Te paso ${nFotos} fotos de la misma comida: júntalas en un solo análisis.`);
  if (comentario) partes.push(`Comentario del usuario: ${comentario}`);
  if (anterior) partes.push(`Tu análisis anterior (con los cambios que ya hizo el usuario):\n${JSON.stringify(anterior)}`);
  if (correccion) partes.push(`Corrección del usuario: ${correccion}\nRehaz el análisis teniéndola en cuenta.`);
  return partes.length ? partes.join("\n\n") : nFotos > 1 ? "Analiza estas fotos." : "Analiza esta foto.";
}

export class SinIA extends Error {
  constructor() { super("El análisis de fotos está apagado en este servidor. Apunta la comida con el buscador, el código de barras o tus platos."); this.codigo = 503; }
}

// Una foto (base64) o varias (lista de base64) de la misma comida.
export function analizarFoto(imagenes, opciones = {}) {
  const modo = modoIA();
  if (modo === "no") return Promise.reject(new SinIA());
  const lista = Array.isArray(imagenes) ? imagenes : [imagenes];
  const contenido = [
    ...lista.map((data) => ({ type: "image", source: { type: "base64", media_type: opciones.tipoMime || "image/jpeg", data } })),
    { type: "text", text: textoPeticion({ ...opciones, nFotos: lista.length }) },
  ];
  return pedir(modo, SISTEMA, contenido, opciones.limiteMs).then(limpiarResultado);
}

// Un plato descrito con palabras, sin foto: mismo formato de respuesta y un término para buscarle una imagen.
export const SISTEMA_TEXTO = `Eres un dietista-nutricionista experto, con conocimiento de las tablas BEDCA y USDA y de los platos y productos habituales en España.
El usuario te describe con palabras lo que ha comido o un plato suyo. Separa cada alimento, estima sus gramos (si no los da, usa una ración normal en España, cocinado y con su aceite) y calcula su nutrición.
Responde SOLO con un objeto JSON, sin texto antes ni después, con esta forma:
{"tipo":"plato"|"producto",
 "busqueda":"tortilla de patatas",
 "alimentos":[{"nombre":"Tortilla de patatas","gramos":150,"kcal":290,"proteinas":9,"hidratos":20,"azucares":1,"grasas":19,"saturadas":3,"fibra":2,"sal":0.8,"confianza":"alta"|"media"|"baja","nota":"..."}],
 "nota":"Observación breve para el usuario (p. ej. 'Sin cantidad: he puesto una ración normal')."}
"busqueda": dos o tres palabras en español para encontrar una foto del plato o del producto en una enciclopedia (el plato típico, o el producto y su marca si es de marca).
Los valores de cada alimento son para sus gramos, no por 100 g. Nombres en español de España, cortos y claros.
Si no describe comida, devuelve {"tipo":"ninguno","busqueda":"","alimentos":[],"nota":"No entiendo qué comida es. Descríbela un poco más."}.
Si te llega tu análisis anterior con una corrección del usuario, rehaz el análisis completo aplicando la corrección.`;

export function analizarTexto(descripcion, { anterior = null, correccion = "", limiteMs } = {}) {
  const modo = modoIA();
  if (modo === "no") return Promise.reject(new SinIA());
  const partes = [`Lo que describe el usuario: ${descripcion}`];
  if (anterior) partes.push(`Tu análisis anterior (con los cambios que ya hizo el usuario):\n${JSON.stringify(anterior)}`);
  if (correccion) partes.push(`Corrección del usuario: ${correccion}\nRehaz el análisis teniéndola en cuenta.`);
  return pedir(modo, SISTEMA_TEXTO, [{ type: "text", text: partes.join("\n\n") }], limiteMs).then(limpiarResultado);
}

// Cualquier petición a Claude que devuelve texto: por la API o por Claude Code.
export function pedir(modo, sistema, contenido, limiteMs = 90_000) {
  return modo === "api" ? conApi(sistema, contenido, limiteMs) : conClaudeCode(sistema, contenido, limiteMs);
}

let cliente = null;
async function conApi(sistema, contenido, limiteMs) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Falta ANTHROPIC_API_KEY para analizar fotos con la API de Claude.");
  if (!cliente) {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    cliente = new Anthropic({ timeout: limiteMs, maxRetries: 1 });
  }
  let r;
  try {
    r = await cliente.beta.messages.create({
      model: MODELO_API,
      max_tokens: 8000,
      system: sistema,
      output_config: { effort: "medium" },
      // Si el modelo declina por error, la API lo reintenta sola con otro modelo en la misma llamada.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: contenido }],
    });
  } catch (e) {
    const s = e?.status;
    if (s === 401 || s === 403) throw new Error("La clave de la API de Claude no vale. Revisa ANTHROPIC_API_KEY.");
    if (s === 429) throw new Error("La API de Claude va saturada o sin saldo. Prueba en un rato.");
    throw new Error(`No pude hablar con la API de Claude: ${e?.message || e}`);
  }
  if (r.stop_reason === "refusal") throw new Error("Claude no ha querido responder a esto. Prueba de otra forma.");
  return r.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

function conClaudeCode(sistema, contenido, limiteMs) {
  fs.mkdirSync(CWD, { recursive: true });
  return new Promise((ok, mal) => {
    const args = ["-p", "--model", MODELO, "--system-prompt", sistema, "--tools", "", "--strict-mcp-config",
      "--setting-sources", "project", "--disable-slash-commands", "--no-session-persistence",
      "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"];
    const hijo = spawn(BIN, args, { cwd: CWD, stdio: ["pipe", "pipe", "pipe"] });
    let salida = "", errores = "", terminado = false;
    const acabar = (fn, v) => { if (terminado) return; terminado = true; clearTimeout(reloj); hijo.kill(); fn(v); };
    const reloj = setTimeout(() => acabar(mal, new Error("Claude ha tardado demasiado. Prueba otra vez.")), limiteMs);
    hijo.on("error", (e) => acabar(mal, new Error(`No se pudo lanzar Claude: ${e.message}`)));
    hijo.stderr.on("data", (d) => { errores = (errores + d).slice(-2000); });
    hijo.stdout.on("data", (d) => {
      salida += d;
      let i;
      while ((i = salida.indexOf("\n")) >= 0) {
        const linea = salida.slice(0, i); salida = salida.slice(i + 1);
        if (!linea.trim()) continue;
        let ev; try { ev = JSON.parse(linea); } catch { continue; }
        if (ev.type === "result") {
          if (ev.is_error) return acabar(mal, new Error(ev.result || "Claude devolvió un error"));
          acabar(ok, ev.result);
        }
      }
    });
    hijo.on("close", (code) => acabar(mal, new Error(`Claude se cerró (${code}) sin responder. ${errores.slice(-200)}`)));
    hijo.stdin.on("error", () => {}); // si claude se cierra antes de leer, lo cuenta «close»
    hijo.stdin.write(JSON.stringify({ type: "user", message: { role: "user", content: contenido } }) + "\n");
    hijo.stdin.end();
  });
}
