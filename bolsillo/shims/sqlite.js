// node:sqlite (DatabaseSync) sobre sql.js (SQLite en WebAssembly). La base vive en memoria y se guarda entera
// en IndexedDB después de cada cambio.
import * as idb from "./idb.js";

let SQL = null, base = null;
export async function cargarSqlite(initSqlJs, rutaWasm) {
  SQL = await initSqlJs({ locateFile: () => rutaWasm });
  const guardada = await idb.leer("base", "aurelia.db");
  base = guardada ? new SQL.Database(new Uint8Array(guardada)) : new SQL.Database();
}
let cambiosGuardados = 0;
export async function guardarBase() {
  if (!base) return;
  const ahora = base.exec("SELECT total_changes()")[0].values[0][0];
  if (ahora === cambiosGuardados) return;
  await idb.guardar("base", "aurelia.db", base.export().buffer);
  cambiosGuardados = ahora;
}
// Tras importar una base desde fuera (copia de seguridad en binario no se usa: la app importa JSON).

const valor = (v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v);
function parametros(lista) {
  if (lista.length === 1 && lista[0] && typeof lista[0] === "object" && !(lista[0] instanceof Uint8Array) && !Array.isArray(lista[0])) {
    const o = {};
    for (const [k, v] of Object.entries(lista[0])) o[/^[:$@]/.test(k) ? k : `:${k}`] = valor(v), o[`$${k.replace(/^[:$@]/, "")}`] = valor(v), o[`@${k.replace(/^[:$@]/, "")}`] = valor(v);
    return o;
  }
  return lista.map(valor);
}

class Sentencia {
  constructor(sql) { this.sql = sql; }
  _st(params) {
    const st = base.prepare(this.sql);
    if (params.length) st.bind(parametros(params));
    return st;
  }
  all(...p) {
    const st = this._st(p), filas = [];
    try { while (st.step()) filas.push(st.getAsObject()); } finally { st.free(); }
    return filas;
  }
  get(...p) {
    const st = this._st(p);
    try { return st.step() ? st.getAsObject() : undefined; } finally { st.free(); }
  }
  run(...p) {
    const st = this._st(p);
    try { st.step(); } finally { st.free(); }
    const id = base.exec("SELECT last_insert_rowid()")[0].values[0][0];
    return { changes: base.getRowsModified(), lastInsertRowid: id };
  }
  *iterate(...p) { yield* this.all(...p); }
}

export class DatabaseSync {
  constructor() { if (!base) throw new Error("SQLite aún no está cargado"); }
  exec(sql) { base.exec(sql); }
  prepare(sql) { return new Sentencia(sql); }
  close() {}
}
export default { DatabaseSync };
