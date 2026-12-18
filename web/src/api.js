// Cliente de la API. Las marcas hechas sin red se guardan y se envían al volver la conexión.
const COLA = "aurelia-cola";

export class ErrorApi extends Error {}

// Escrituras en curso: el aviso de cambios sin guardar espera a que acaben para saber si se guardó.
let enVuelo = 0, fallos = 0, alAcabar = [];
export const fallosEscritura = () => fallos;
export const esperarEscrituras = () => (enVuelo ? new Promise((r) => alAcabar.push(r)) : Promise.resolve());

export async function api(ruta, opciones = {}) {
  if ((opciones.metodo || "GET") === "GET") return pedir(ruta, opciones);
  enVuelo++;
  try { return await pedir(ruta, opciones); }
  catch (e) { fallos++; throw e; }
  finally { if (--enVuelo === 0) { const fs = alAcabar; alAcabar = []; fs.forEach((f) => f()); } }
}

async function pedir(ruta, { metodo = "GET", cuerpo } = {}) {
  const r = await fetch(`/api/${ruta}`, {
    method: metodo,
    headers: cuerpo ? { "content-type": "application/json" } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorApi(datos.error || `Error ${r.status}`);
  return datos;
}

const leerCola = () => { try { return JSON.parse(localStorage.getItem(COLA)) || []; } catch { return []; } };
const guardarCola = (c) => localStorage.setItem(COLA, JSON.stringify(c));

export async function marcar(habito_id, fecha, cantidad) {
  try {
    return await api("marcar", { metodo: "POST", cuerpo: { habito_id, fecha, cantidad } });
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    // Sin red: la última marca de cada hábito y día es la que vale.
    const cola = leerCola().filter((m) => !(m.habito_id === habito_id && m.fecha === fecha));
    cola.push({ habito_id, fecha, cantidad });
    guardarCola(cola);
    return null;
  }
}

export async function vaciarCola() {
  const cola = leerCola();
  if (!cola.length) return 0;
  const hechas = [];
  for (const m of cola) {
    try { await api("marcar", { metodo: "POST", cuerpo: m }); hechas.push(m); }
    catch (e) { if (e instanceof ErrorApi) hechas.push(m); }
  }
  // Se vuelve a leer: lo que se marcó sin red mientras se enviaba no se pierde.
  const igual = (a, b) => a.habito_id === b.habito_id && a.fecha === b.fecha && a.cantidad === b.cantidad;
  guardarCola(leerCola().filter((m) => !hechas.some((x) => igual(x, m))));
  return hechas.length;
}

export const pendientesDeEnviar = () => leerCola().length;
