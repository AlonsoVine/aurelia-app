// Análisis de fotos en Aurelia de bolsillo: solo con la clave de la API de Claude de cada uno, guardada en su móvil.
// La foto va directa del móvil a la API de Claude; no pasa por ningún otro servidor.
import Anthropic from "@anthropic-ai/sdk";
import { SISTEMA, SISTEMA_TEXTO, limpiarResultado, textoPeticion } from "../servidor/vision.mjs";
import * as idb from "./shims/idb.js";

export { limpiarResultado, textoPeticion };
const MODELO = "claude-sonnet-5-5";
let clave = null, cliente = null;

export async function cargarClave() { clave = (await idb.leer("base", "clave-api")) || null; }
export async function ponerClave(nueva) {
  const c = String(nueva || "").trim();
  if (c && !/^sk-ant-[\w-]{20,}$/.test(c)) throw new Error("Eso no parece una clave de la API de Claude (empieza por sk-ant-).");
  if (c) await idb.guardar("base", "clave-api", c); else await idb.borrar("base", "clave-api");
  clave = c || null; cliente = null;
  return { modo: modoIA(), clave: true };
}
export const modoIA = () => (clave ? "api" : "no");

export class SinIA extends Error {
  constructor() { super("Para analizar fotos, pon tu clave de la API de Claude. Mientras, apunta la comida con el buscador, el código de barras o tus platos."); this.codigo = 503; }
}

// Una petición a Claude desde el móvil, con la clave de cada uno. Sirve para fotos, descripciones y el plan de entreno.
async function llamar(sistema, contenido) {
  if (!clave) throw new SinIA();
  cliente ??= new Anthropic({ apiKey: clave, dangerouslyAllowBrowser: true, timeout: 90_000, maxRetries: 1 });
  let r;
  try {
    r = await cliente.beta.messages.create({
      model: MODELO,
      max_tokens: 8000,
      system: sistema,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: contenido }],
    });
  } catch (e) {
    const s = e?.status;
    if (s === 401 || s === 403) throw new Error("Tu clave de la API de Claude no vale. Cámbiala en Comida › Foto.");
    if (s === 429) throw new Error("La API de Claude va saturada o tu cuenta no tiene saldo. Prueba en un rato.");
    throw new Error(`No pude hablar con la API de Claude: ${e?.message || e}`);
  }
  if (r.stop_reason === "refusal") throw new Error("Claude no ha querido responder a esto. Prueba de otra forma.");
  return r.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}
const entender = (texto) => { try { return limpiarResultado(texto); } catch (e) { throw new Error(`No entendí la respuesta de Claude: ${e.message}`); } };

export async function analizarFoto(imagenBase64, { comentario = "", anterior = null, correccion = "", tipoMime = "image/jpeg" } = {}) {
  return entender(await llamar(SISTEMA, [
    { type: "image", source: { type: "base64", media_type: tipoMime, data: imagenBase64 } },
    { type: "text", text: textoPeticion({ comentario, anterior, correccion }) },
  ]));
}

export async function analizarTexto(descripcion, { anterior = null, correccion = "" } = {}) {
  const partes = [`Lo que describe el usuario: ${descripcion}`];
  if (anterior) partes.push(`Tu análisis anterior (con los cambios que ya hizo el usuario):\n${JSON.stringify(anterior)}`);
  if (correccion) partes.push(`Corrección del usuario: ${correccion}\nRehaz el análisis teniéndola en cuenta.`);
  return entender(await llamar(SISTEMA_TEXTO, [{ type: "text", text: partes.join("\n\n") }]));
}

// Mismo contrato que el servidor: devuelve el texto de Claude (el plan de entreno lo interpreta quien llama).
export function pedir(modo, sistema, contenido) {
  return llamar(sistema, contenido);
}
