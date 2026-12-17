// Almacén del móvil: IndexedDB con dos tablas, la base (un solo valor) y los archivos (fotos…).
const NOMBRE = "aurelia-bolsillo";
let abierta = null;
function abrir() {
  return (abierta ??= new Promise((ok, mal) => {
    const r = indexedDB.open(NOMBRE, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("base"); r.result.createObjectStore("archivos"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  }));
}
const tx = async (almacen, modo, fn) => {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction(almacen, modo);
    const r = fn(t.objectStore(almacen));
    t.oncomplete = () => ok(r?.result);
    t.onerror = () => mal(t.error);
    t.onabort = () => mal(t.error || new Error("Escritura cancelada"));
  });
};
export const leer = (almacen, clave) => tx(almacen, "readonly", (s) => s.get(clave));
export const guardar = (almacen, clave, valor) => tx(almacen, "readwrite", (s) => s.put(valor, clave));
export const borrar = (almacen, clave) => tx(almacen, "readwrite", (s) => s.delete(clave));
export async function todo(almacen) {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const salida = new Map();
    const r = db.transaction(almacen, "readonly").objectStore(almacen).openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return ok(salida); salida.set(c.key, c.value); c.continue(); };
    r.onerror = () => mal(r.error);
  });
}
