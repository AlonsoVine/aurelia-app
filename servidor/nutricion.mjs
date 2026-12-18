// Comida: perfil y objetivos, registro por comidas, alimentos (propios, Open Food Facts y aprendidos de fotos) y análisis de fotos.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ErrorUso, texto, numero } from "./api.mjs";
import { leerAjuste, guardarAjuste } from "./db.mjs";
import { fechaLocal, sumarDias } from "./hoy.mjs";
import { analizarFoto, analizarTexto, modoIA, SinIA } from "./vision.mjs";

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS alimentos (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, marca TEXT, codigo TEXT UNIQUE,
  kcal REAL NOT NULL DEFAULT 0, proteinas REAL NOT NULL DEFAULT 0, hidratos REAL NOT NULL DEFAULT 0, azucares REAL NOT NULL DEFAULT 0,
  grasas REAL NOT NULL DEFAULT 0, saturadas REAL NOT NULL DEFAULT 0, fibra REAL NOT NULL DEFAULT 0, sal REAL NOT NULL DEFAULT 0,
  racion REAL, origen TEXT NOT NULL DEFAULT 'propio', usos INTEGER NOT NULL DEFAULT 0, favorito INTEGER NOT NULL DEFAULT 0,
  ultimo_uso TEXT, activo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS registro_comida (
  id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, comida TEXT NOT NULL, nombre TEXT NOT NULL, gramos REAL NOT NULL,
  kcal REAL NOT NULL DEFAULT 0, proteinas REAL NOT NULL DEFAULT 0, hidratos REAL NOT NULL DEFAULT 0, azucares REAL NOT NULL DEFAULT 0,
  grasas REAL NOT NULL DEFAULT 0, saturadas REAL NOT NULL DEFAULT 0, fibra REAL NOT NULL DEFAULT 0, sal REAL NOT NULL DEFAULT 0,
  alimento_id INTEGER REFERENCES alimentos(id) ON DELETE SET NULL, origen TEXT, foto TEXT,
  creado TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS registro_fecha ON registro_comida(fecha);
CREATE TABLE IF NOT EXISTS comidas_guardadas (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, items TEXT NOT NULL, creada TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS pesos (fecha TEXT PRIMARY KEY, kg REAL NOT NULL, grasa REAL, nota TEXT);
`;

export const NUTRIENTES = ["kcal", "proteinas", "hidratos", "azucares", "grasas", "saturadas", "fibra", "sal"];
export const COMIDAS_DEFECTO = [
  { id: "desayuno", nombre: "Desayuno" }, { id: "comida", nombre: "Comida" }, { id: "merienda", nombre: "Merienda" },
  { id: "cena", nombre: "Cena" }, { id: "picoteo", nombre: "Picoteo" },
];
export const ACTIVIDAD = { sedentario: 1.2, ligero: 1.375, moderado: 1.55, alto: 1.725, muy_alto: 1.9 };
export const PERFIL_DEFECTO = {
  sexo: "hombre", nacimiento: null, altura: null, peso_inicial: null, peso_ideal: null, actividad: "moderado",
  ritmo: 0.5, proteina_kg: 2, grasa_kg: 0.8,
};
const OFF = "https://world.openfoodfacts.org";
const AGENTE = "Aurelia/1.0 (app personal de bienestar)";
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

export function edadDe(nacimiento, hoy = fechaLocal()) {
  if (!nacimiento) return null;
  const [a, m, d] = nacimiento.split("-").map(Number);
  const [ha, hm, hd] = hoy.split("-").map(Number);
  return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
}

// Objetivos: gasto (Mifflin-St Jeor × actividad) menos el déficit del ritmo elegido; proteína y grasa por kg; hidratos, el resto.
export function calcularObjetivos(perfil, peso, hoy = fechaLocal()) {
  const edad = edadDe(perfil.nacimiento, hoy);
  if (!peso || !perfil.altura || !edad) return null;
  const basal = 10 * peso + 6.25 * perfil.altura - 5 * edad + (perfil.sexo === "mujer" ? -161 : 5);
  const gasto = basal * (ACTIVIDAD[perfil.actividad] || 1.55);
  const deficit = Math.max(0, Number(perfil.ritmo) || 0) * 7700 / 7;
  const minimo = perfil.sexo === "mujer" ? 1200 : 1500;
  const bruto = Math.max(minimo, basal, gasto - deficit);
  const kcal = Math.round(bruto / 10) * 10;
  const proteinas = Math.round(peso * (perfil.proteina_kg || 2));
  const grasas = Math.round(peso * (perfil.grasa_kg || 0.8));
  const hidratos = Math.max(0, Math.round((kcal - proteinas * 4 - grasas * 9) / 4));
  return {
    kcal, proteinas, hidratos, grasas, fibra: perfil.sexo === "mujer" ? 25 : 30, azucares: 50, sal: 5,
    detalle: { basal: Math.round(basal), gasto: Math.round(gasto), deficit: Math.round(deficit), edad, limitado: deficit > 0 && bruto > gasto - deficit },
  };
}

const deOff = (p) => {
  const n = p.nutriments || {};
  const kcal = n["energy-kcal_100g"] ?? (n["energy_100g"] ? n["energy_100g"] / 4.184 : null);
  if (kcal == null) return null;
  return {
    nombre: String(p.product_name_es || p.product_name || "").trim().slice(0, 80) || "Producto sin nombre",
    marca: p.brands ? String(p.brands).split(",")[0].trim().slice(0, 40) : null,
    codigo: p.code || null,
    kcal: r1(kcal), proteinas: r1(n.proteins_100g), hidratos: r1(n.carbohydrates_100g), azucares: r1(n.sugars_100g),
    grasas: r1(n.fat_100g), saturadas: r1(n["saturated-fat_100g"]), fibra: r1(n.fiber_100g), sal: r1(n.salt_100g),
    racion: Number(p.serving_quantity) || null, origen: "off",
  };
};

const FOTOS_MAX = 4;

export function crearNutricion(db, dirDatos, { analizarImagen = analizarFoto, analizarDescripcion = analizarTexto, buscarFuera = fetch } = {}) {
  db.exec(ESQUEMA);
  if (!db.prepare("PRAGMA table_info(registro_comida)").all().some((c) => c.name === "plato_id")) db.exec("ALTER TABLE registro_comida ADD COLUMN plato_id INTEGER");
  // unidad_g: los gramos de una ración tal como se apuntó la primera vez (2 biscotes = 20 g, una cerveza = 330 g).
  // gramos / unidad_g son las raciones que llevas; NULL en lo antiguo = una ración.
  if (!db.prepare("PRAGMA table_info(registro_comida)").all().some((c) => c.name === "unidad_g")) db.exec("ALTER TABLE registro_comida ADD COLUMN unidad_g REAL");
  const dirFotos = path.join(dirDatos, "fotos");

  const comidas = () => leerAjuste(db, "comidas", COMIDAS_DEFECTO);
  const perfil = () => ({ ...PERFIL_DEFECTO, ...leerAjuste(db, "perfil", {}) });
  const pesoActual = () => db.prepare("SELECT kg FROM pesos ORDER BY fecha DESC LIMIT 1").get()?.kg ?? perfil().peso_inicial ?? null;

  function objetivos() {
    const p = perfil();
    const calculados = calcularObjetivos(p, pesoActual());
    const guardados = leerAjuste(db, "objetivos", { modo: "auto" });
    if (guardados.modo === "manual") return { ...guardados, calculados };
    return { modo: "auto", ...(calculados || { kcal: 2000, proteinas: 140, hidratos: 200, grasas: 65, fibra: 30, azucares: 50, sal: 5 }), calculados, sinPerfil: !calculados };
  }

  function guardarPerfil(b) {
    const p = b.perfil || {};
    const nuevo = {
      sexo: p.sexo === "mujer" ? "mujer" : "hombre",
      nacimiento: p.nacimiento && /^\d{4}-\d{2}-\d{2}$/.test(p.nacimiento) ? p.nacimiento : null,
      altura: numero(p.altura, "Altura", 100, 250), peso_inicial: numero(p.peso_inicial, "Peso", 30, 300),
      peso_ideal: numero(p.peso_ideal, "Peso ideal", 30, 300),
      actividad: ACTIVIDAD[p.actividad] ? p.actividad : "moderado",
      ritmo: numero(p.ritmo, "Ritmo", 0, 1.5) ?? 0.5,
      proteina_kg: numero(p.proteina_kg, "Proteína por kg", 0.8, 3.5) ?? 2,
      grasa_kg: numero(p.grasa_kg, "Grasa por kg", 0.3, 2) ?? 0.8,
    };
    // Todo se valida antes de guardar nada.
    const o = b.objetivos || {};
    let objetivosNuevos = { modo: "auto" };
    if (o.modo === "manual") {
      objetivosNuevos = { modo: "manual" };
      for (const k of ["kcal", "proteinas", "hidratos", "grasas", "fibra", "azucares", "sal"]) objetivosNuevos[k] = numero(o[k], k, 0, 10000) ?? 0;
      if (!objetivosNuevos.kcal) throw new ErrorUso("Pon tus calorías diarias");
    }
    let lista = null;
    if (Array.isArray(b.comidas)) {
      lista = b.comidas.map((c) => ({ id: texto(c.id || c.nombre, "la comida", 30).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-"), nombre: texto(c.nombre, "el nombre", 30) }));
      if (!lista.length || lista.length > 8) throw new ErrorUso("Entre 1 y 8 comidas al día");
    }
    guardarAjuste(db, "perfil", nuevo);
    guardarAjuste(db, "objetivos", objetivosNuevos);
    if (lista) guardarAjuste(db, "comidas", lista);
    return datosPerfil();
  }

  const datosPerfil = () => ({ perfil: perfil(), objetivos: objetivos(), peso_actual: pesoActual(), comidas: comidas(), actividades: Object.keys(ACTIVIDAD) });

  // ── Registro ──
  function dia(fecha) {
    const items = db.prepare("SELECT * FROM registro_comida WHERE fecha = ? ORDER BY id").all(fecha)
      .map((x) => ({ ...x, unidad_g: x.unidad_g ?? x.gramos, raciones: Math.round((x.gramos / (x.unidad_g ?? x.gramos)) * 100) / 100 }));
    const totales = Object.fromEntries(NUTRIENTES.map((k) => [k, r1(items.reduce((a, x) => a + x[k], 0))]));
    return { fecha, comidas: comidas(), items, totales, objetivos: objetivos() };
  }

  function valores(b) {
    const v = {};
    for (const k of NUTRIENTES) v[k] = numero(b[k], k, 0, 100000) ?? 0;
    return v;
  }
  const escalar = (por100, gramos) => Object.fromEntries(NUTRIENTES.map((k) => [k, r1((por100[k] || 0) * gramos / 100)]));

  const insertar = db.prepare(`INSERT INTO registro_comida (fecha, comida, nombre, gramos, ${NUTRIENTES.join(", ")}, alimento_id, origen, foto)
    VALUES (?, ?, ?, ?, ${NUTRIENTES.map(() => "?").join(", ")}, ?, ?, ?)`);

  function validarDestino(b) {
    const fecha = b.fecha || fechaLocal();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new ErrorUso("Fecha no válida");
    if (!comidas().some((c) => c.id === b.comida)) throw new ErrorUso("Elige a qué comida va");
    return fecha;
  }

  // Lo mismo, en la misma comida y con la misma ración, suma raciones en su fila en vez de duplicarse.
  function sumarOInsertar(fecha, comida, nombre, gramos, v, alimentoId, origen, foto, platoId = null) {
    const ya = db.prepare(`SELECT * FROM registro_comida WHERE fecha = ? AND comida = ? AND nombre = ? AND COALESCE(alimento_id, 0) = ? AND COALESCE(plato_id, 0) = ?
      AND ABS(COALESCE(unidad_g, gramos) - ?) < 0.05 ORDER BY id DESC LIMIT 1`).get(fecha, comida, nombre, alimentoId || 0, platoId || 0, gramos);
    if (ya) {
      db.prepare(`UPDATE registro_comida SET unidad_g = ?, gramos = ?, ${NUTRIENTES.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
        .run(ya.unidad_g ?? ya.gramos, r1(ya.gramos + gramos), ...NUTRIENTES.map((k) => r1(ya[k] + v[k])), ya.id);
      return ya.id;
    }
    return Number(db.prepare(`INSERT INTO registro_comida (fecha, comida, nombre, gramos, unidad_g, ${NUTRIENTES.join(", ")}, alimento_id, origen, foto, plato_id)
      VALUES (?, ?, ?, ?, ?, ${NUTRIENTES.map(() => "?").join(", ")}, ?, ?, ?, ?)`)
      .run(fecha, comida, nombre, gramos, gramos, ...NUTRIENTES.map((k) => v[k]), alimentoId, origen, foto, platoId).lastInsertRowid);
  }

  // Cambiar las raciones de lo apuntado: «de esto me tomo otra». Los nutrientes se escalan con la cantidad.
  function cambiarRaciones(id, b) {
    const x = db.prepare("SELECT * FROM registro_comida WHERE id = ?").get(id);
    if (!x) throw new ErrorUso("Ese registro no existe", 404);
    const unidad = x.unidad_g ?? x.gramos;
    const actuales = x.gramos / unidad;
    const raciones = b.sumar != null ? actuales + (numero(b.sumar, "Raciones", -50, 50) ?? 0) : numero(b.raciones, "Raciones", 0, 50);
    if (raciones == null || !(raciones >= 0.25)) throw new ErrorUso("Menos de un cuarto de ración no vale: si no lo comiste, quítalo");
    if (raciones > 50) throw new ErrorUso("Más de 50 raciones no parece real");
    const gramos = unidad * raciones, f = gramos / x.gramos;
    db.prepare(`UPDATE registro_comida SET unidad_g = ?, gramos = ?, ${NUTRIENTES.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
      .run(unidad, r1(gramos), ...NUTRIENTES.map((k) => r1(x[k] * f)), id);
    return dia(x.fecha);
  }

  function usar(alimentoId) {
    db.prepare("UPDATE alimentos SET usos = usos + 1, ultimo_uso = datetime('now','localtime') WHERE id = ?").run(alimentoId);
  }

  function anadir(b) {
    const fecha = validarDestino(b);
    const gramos = numero(b.gramos, "Cantidad", 0.1, 5000);
    if (!gramos) throw new ErrorUso("Pon la cantidad en gramos");
    if (b.alimento_id) {
      const a = db.prepare("SELECT * FROM alimentos WHERE id = ?").get(numero(b.alimento_id, "Alimento", 1));
      if (!a) throw new ErrorUso("Ese alimento no existe", 404);
      const v = escalar(a, gramos);
      sumarOInsertar(fecha, b.comida, a.marca ? `${a.nombre} (${a.marca})` : a.nombre, gramos, v, a.id, a.origen, null);
      usar(a.id);
    } else {
      const v = valores(b);
      sumarOInsertar(fecha, b.comida, texto(b.nombre, "el nombre"), gramos, v, null, b.origen === "ia" ? "ia" : "manual", null);
    }
    return dia(fecha);
  }

  // Guarda lo que devolvió la foto (ya corregido por el usuario) y aprende cada alimento como propio.
  function anadirLote(b) {
    const fecha = validarDestino(b);
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) throw new ErrorUso("No hay alimentos que guardar");
    const foto = b.foto && /^[\w-]+\/[\w-]+\.jpg$/.test(b.foto) ? b.foto : null;
    db.exec("BEGIN");
    try {
      for (const it of b.items) {
        const nombre = texto(it.nombre, "el nombre");
        const gramos = numero(it.gramos, "Cantidad", 0.1, 5000) || 100;
        const v = valores(it);
        let alimentoId = null;
        if (b.aprender !== false && gramos > 0) {
          const por100 = Object.fromEntries(NUTRIENTES.map((k) => [k, r1(v[k] * 100 / gramos)]));
          const ya = db.prepare("SELECT id FROM alimentos WHERE nombre = ? AND origen = 'ia' AND activo = 1").get(nombre);
          if (ya) { db.prepare(`UPDATE alimentos SET ${NUTRIENTES.map((k) => `${k} = ?`).join(", ")}, racion = ? WHERE id = ?`).run(...NUTRIENTES.map((k) => por100[k]), gramos, ya.id); alimentoId = ya.id; }
          else alimentoId = Number(db.prepare(`INSERT INTO alimentos (nombre, ${NUTRIENTES.join(", ")}, racion, origen) VALUES (?, ${NUTRIENTES.map(() => "?").join(", ")}, ?, 'ia')`)
            .run(nombre, ...NUTRIENTES.map((k) => por100[k]), gramos).lastInsertRowid);
          usar(alimentoId);
        }
        insertar.run(fecha, b.comida, nombre, gramos, ...NUTRIENTES.map((k) => v[k]), alimentoId, "ia", foto);
      }
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    return dia(fecha);
  }

  function editar(id, b) {
    const x = db.prepare("SELECT * FROM registro_comida WHERE id = ?").get(id);
    if (!x) throw new ErrorUso("Ese registro no existe", 404);
    const gramos = numero(b.gramos, "Cantidad", 0.1, 5000) ?? x.gramos;
    const f = gramos / x.gramos;
    const comida = b.comida && comidas().some((c) => c.id === b.comida) ? b.comida : x.comida;
    // Con una sola ración, cambiar los gramos es corregir la ración; con varias, la ración se queda y cambian las raciones.
    const unidad = x.unidad_g ?? x.gramos;
    const nuevaUnidad = Math.abs(x.gramos - unidad) < 0.05 ? gramos : unidad;
    db.prepare(`UPDATE registro_comida SET gramos = ?, unidad_g = ?, comida = ?, ${NUTRIENTES.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
      .run(gramos, nuevaUnidad, comida, ...NUTRIENTES.map((k) => r1(x[k] * f)), id);
    return dia(x.fecha);
  }

  function copiar(b) {
    const a = validarDestino(b);
    const de = b.de || sumarDias(a, -1);
    const items = db.prepare("SELECT * FROM registro_comida WHERE fecha = ? AND comida = ?").all(de, b.comida);
    if (!items.length) throw new ErrorUso("Ese día no tiene nada en esta comida");
    for (const x of items) insertar.run(a, b.comida, x.nombre, x.gramos, ...NUTRIENTES.map((k) => x[k]), x.alimento_id, x.origen, null);
    return dia(a);
  }

  // ── Alimentos ──
  const filaAlimento = (a) => ({ ...a, favorito: !!a.favorito });
  function buscarLocal(q) {
    if (!q) return db.prepare("SELECT * FROM alimentos WHERE activo = 1 AND (usos > 0 OR favorito = 1) ORDER BY favorito DESC, ultimo_uso DESC LIMIT 30").all().map(filaAlimento);
    const n = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const p = n(q).split(/\s+/);
    return db.prepare("SELECT * FROM alimentos WHERE activo = 1").all()
      .filter((a) => { const t = n(`${a.nombre} ${a.marca || ""}`); return p.every((w) => t.includes(w)); })
      .sort((x, y) => y.favorito - x.favorito || y.usos - x.usos).slice(0, 30).map(filaAlimento);
  }

  function guardarDeFuera(a) {
    if (a.codigo) {
      const ya = db.prepare("SELECT * FROM alimentos WHERE codigo = ?").get(a.codigo);
      if (ya) return ya;
    }
    const id = Number(db.prepare(`INSERT INTO alimentos (nombre, marca, codigo, ${NUTRIENTES.join(", ")}, racion, origen)
      VALUES (?, ?, ?, ${NUTRIENTES.map(() => "?").join(", ")}, ?, ?)`).run(a.nombre, a.marca, a.codigo, ...NUTRIENTES.map((k) => a[k]), a.racion, a.origen).lastInsertRowid);
    return db.prepare("SELECT * FROM alimentos WHERE id = ?").get(id);
  }

  async function buscarOff(q) {
    const campos = "code,product_name,product_name_es,brands,nutriments,serving_quantity";
    const pedir = async (url, ms) => {
      const r = await buscarFuera(url, { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(ms) });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    let productos;
    try {
      // Buscador clásico filtrado a España (mejores resultados aquí); si falla, el buscador nuevo, mundial.
      const d = await pedir(`${OFF}/cgi/search.pl?${new URLSearchParams({ search_terms: q, search_simple: 1, action: "process", json: 1, page_size: 24, cc: "es", lc: "es", fields: campos })}`, 7000);
      productos = d.products || [];
      if (!productos.length) throw new Error("vacío");
    } catch {
      try { productos = (await pedir(`https://search.openfoodfacts.org/search?page_size=24&fields=${campos}&q=${encodeURIComponent(q)}`, 8000)).hits || []; }
      catch { throw new ErrorUso("Open Food Facts no responde ahora. Prueba en un rato.", 502); }
    }
    return productos.map((p) => deOff({ ...p, brands: Array.isArray(p.brands) ? p.brands.map((b) => String(b).replace(/^\w\w:/, "")).join(",") : p.brands })).filter(Boolean);
  }

  async function porCodigo(codigo) {
    if (!/^\d{6,14}$/.test(codigo)) throw new ErrorUso("Código de barras no válido");
    const local = db.prepare("SELECT * FROM alimentos WHERE codigo = ?").get(codigo);
    if (local) return filaAlimento(local);
    const r = await buscarFuera(`${OFF}/api/v2/product/${codigo}.json?fields=code,product_name,product_name_es,brands,nutriments,serving_quantity`,
      { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(12000) });
    const d = r.ok ? await r.json() : null;
    const a = d?.product ? deOff({ ...d.product, code: codigo }) : null;
    if (!a) throw new ErrorUso("No encuentro ese producto. Haz una foto de la etiqueta y te leo los valores.", 404);
    return filaAlimento(guardarDeFuera(a));
  }

  function crearAlimento(b) {
    const v = valores(b);
    const id = Number(db.prepare(`INSERT INTO alimentos (nombre, marca, ${NUTRIENTES.join(", ")}, racion, origen) VALUES (?, ?, ${NUTRIENTES.map(() => "?").join(", ")}, ?, 'propio')`)
      .run(texto(b.nombre, "el nombre"), texto(b.marca, "la marca", 40, true), ...NUTRIENTES.map((k) => v[k]), numero(b.racion, "Ración", 1, 5000)).lastInsertRowid);
    return filaAlimento(db.prepare("SELECT * FROM alimentos WHERE id = ?").get(id));
  }

  // ── Fotos ──
  // Un plato descrito con palabras: Claude lo desglosa y se le busca una foto (producto en Open Food Facts o plato en Wikipedia).
  async function analizarDescrito(b) {
    const descripcion = texto(b.descripcion, "la descripción", 400);
    const correccion = texto(b.correccion, "la corrección", 300, true) || "";
    const anterior = b.anterior ? limpiarAnterior(b.anterior) : null;
    let r;
    try { r = await analizarDescripcion(descripcion, { anterior, correccion }); }
    catch (e) { throw new ErrorUso(e.message, e instanceof SinIA ? 503 : 502); }
    const previa = b.foto && /^[\w-]+\/[\w-]+\.jpg$/.test(b.foto) && fs.existsSync(path.join(dirFotos, b.foto)) ? b.foto : null;
    const foto = previa || (r.alimentos.length ? await fotoDe(r.busqueda || r.alimentos[0].nombre, r.tipo === "producto") : null);
    return { ...r, foto, descripcion };
  }
  async function bajarJpeg(url) {
    if (!/^https:\/\/[\w.-]+\.(wikimedia|wikipedia|openfoodfacts)\.org\//.test(url || "")) return null;
    const r = await buscarFuera(url, { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length < 3_000_000 && buf[0] === 0xff && buf[1] === 0xd8 ? buf : null;
  }
  async function fotoDe(busqueda, producto) {
    const q = String(busqueda || "").trim().slice(0, 60);
    if (!q) return null;
    const candidatas = [];
    try {
      if (producto) {
        const d = await (await buscarFuera(`${OFF}/cgi/search.pl?${new URLSearchParams({ search_terms: q, search_simple: 1, action: "process", json: 1, page_size: 3, fields: "image_front_small_url,image_front_url" })}`,
          { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(7000) })).json();
        for (const p of d.products || []) candidatas.push(p.image_front_url || p.image_front_small_url);
      }
      const w = await (await buscarFuera(`https://es.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", generator: "search", gsrsearch: q, gsrlimit: 3, gsrnamespace: 0, prop: "pageimages", piprop: "thumbnail", pithumbsize: 480 })}`,
        { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(7000) })).json();
      const paginas = Object.values(w.query?.pages || {}).sort((a, b) => a.index - b.index);
      for (const p of paginas) if (p.thumbnail?.source) candidatas.push(p.thumbnail.source);
    } catch { /* sin foto: el plato vale igual */ }
    for (const url of candidatas) {
      try {
        const buf = await bajarJpeg(url);
        if (!buf) continue;
        const mes = fechaLocal().slice(0, 7), nombre = `${mes}/${crypto.randomUUID()}.jpg`;
        fs.mkdirSync(path.join(dirFotos, mes), { recursive: true });
        fs.writeFileSync(path.join(dirFotos, nombre), buf);
        return nombre;
      } catch { /* la siguiente */ }
    }
    return null;
  }

  async function analizar(b) {
    if (b.descripcion) return analizarDescrito(b);
    // Varias fotos de lo mismo (el plato y la etiqueta de un ingrediente, por ejemplo): «imagenes», hasta 4.
    // Reanalizar: las mismas fotos ya guardadas («fotos», o «foto» si es una), con el análisis anterior y la corrección.
    const valida = (f) => typeof f === "string" && /^[\w-]+\/[\w-]+\.jpg$/.test(f);
    const guardadas = (Array.isArray(b.fotos) ? b.fotos : b.foto ? [b.foto] : []).filter(valida).slice(0, FOTOS_MAX);
    const reusar = guardadas.length > 0;
    const imgs = [], nombres = [];
    if (reusar) {
      for (const f of guardadas) {
        const archivo = path.join(dirFotos, f);
        if (!fs.existsSync(archivo)) throw new ErrorUso("Esa foto ya no está. Hazla otra vez.", 404);
        imgs.push(fs.readFileSync(archivo).toString("base64")); nombres.push(f);
      }
    } else {
      const entrada = Array.isArray(b.imagenes) ? b.imagenes : [b.imagen];
      if (entrada.length > FOTOS_MAX) throw new ErrorUso(`Como mucho ${FOTOS_MAX} fotos a la vez`);
      const bufs = entrada.map((x) => {
        const img = String(x || "").replace(/^data:image\/\w+;base64,/, "");
        if (!img || img.length > 8_000_000) throw new ErrorUso("La foto no llega o es demasiado grande");
        const buf = Buffer.from(img, "base64");
        if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new ErrorUso("La foto tiene que ser JPEG");
        imgs.push(img);
        return buf;
      });
      const mes = fechaLocal().slice(0, 7);
      fs.mkdirSync(path.join(dirFotos, mes), { recursive: true });
      for (const buf of bufs) {
        const nombre = `${mes}/${crypto.randomUUID()}.jpg`;
        fs.writeFileSync(path.join(dirFotos, nombre), buf);
        nombres.push(nombre);
      }
    }
    const correccion = texto(b.correccion, "la corrección", 300, true) || "";
    if (reusar && !correccion) throw new ErrorUso("Escribe qué hay que corregir");
    const anterior = reusar && b.anterior ? limpiarAnterior(b.anterior) : null;
    try {
      const resultado = await analizarImagen(imgs, { comentario: texto(b.comentario, "el comentario", 300, true) || "", anterior, correccion });
      // «foto» es la principal (la que se ve en lo apuntado y en Mis platos); «fotos», todas, para reanalizar.
      return { foto: nombres[0], fotos: nombres, ...resultado };
    } catch (e) {
      if (!reusar) for (const nombre of nombres) fs.rmSync(path.join(dirFotos, nombre), { force: true });
      if (e instanceof SinIA) throw new ErrorUso(e.message, 503);
      throw new ErrorUso(e.message, 502);
    }
  }
  // Del borrador anterior solo pasa a Claude lo que le sirve: nombres, gramos y nutrientes.
  const limpiarAnterior = (a) => ({
    nota: a.nota ? String(a.nota).slice(0, 300) : null,
    alimentos: (Array.isArray(a.alimentos) ? a.alimentos : []).slice(0, 20).map((x) => ({
      nombre: String(x.nombre || "").slice(0, 80),
      ...Object.fromEntries(["gramos", ...NUTRIENTES].map((k) => [k, Math.round((Number(x[k]) || 0) * 10) / 10])),
    })),
  });

  function foto(req, res, m) {
    const ruta = decodeURIComponent(m[1]);
    if (!/^[\w-]+\/[\w-]+\.jpg$/.test(ruta)) { res.writeHead(400).end(); return; }
    const archivo = path.join(dirFotos, ruta);
    if (!fs.existsSync(archivo)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable" });
    fs.createReadStream(archivo).pipe(res);
  }

  // Lo último apuntado (un registro por nombre), para volver a ponerlo de un toque.
  function recientes() {
    return db.prepare(`SELECT r.* FROM registro_comida r JOIN (SELECT nombre, MAX(id) id, COUNT(*) veces FROM registro_comida
      WHERE fecha >= ? GROUP BY nombre) u ON u.id = r.id ORDER BY r.id DESC LIMIT 12`).all(sumarDias(fechaLocal(), -60));
  }
  // Repetir un registro (otra cerveza): mismo alimento y cantidad, en la fecha y comida que se pida.
  function repetir(id, b) {
    const x = db.prepare("SELECT * FROM registro_comida WHERE id = ?").get(id);
    if (!x) throw new ErrorUso("Ese registro no existe", 404);
    const fecha = b.fecha ? validarDestino({ fecha: b.fecha, comida: b.comida || x.comida }) : x.fecha;
    const comida = b.comida && comidas().some((c) => c.id === b.comida) ? b.comida : x.comida;
    // Sin cantidad, una ración (la que se apuntó), no todo lo que llevaba ese registro.
    const gramos = numero(b.gramos, "Cantidad", 0.1, 5000) ?? (x.unidad_g ?? x.gramos), f = gramos / x.gramos;
    sumarOInsertar(fecha, comida, x.nombre, gramos, Object.fromEntries(NUTRIENTES.map((k) => [k, r1(x[k] * f)])), x.alimento_id, x.origen, x.foto, x.plato_id ?? null);
    if (x.alimento_id) usar(x.alimento_id);
    return dia(fecha);
  }

  // ── Comidas guardadas ──
  function guardarComida(b) {
    const fecha = validarDestino(b);
    const items = db.prepare("SELECT nombre, gramos, alimento_id, " + NUTRIENTES.join(", ") + " FROM registro_comida WHERE fecha = ? AND comida = ?").all(fecha, b.comida);
    if (!items.length) throw new ErrorUso("Esa comida está vacía");
    const id = Number(db.prepare("INSERT INTO comidas_guardadas (nombre, items) VALUES (?, ?)").run(texto(b.nombre, "el nombre"), JSON.stringify(items)).lastInsertRowid);
    return { id };
  }
  const guardadas = () => db.prepare("SELECT * FROM comidas_guardadas ORDER BY nombre").all().map((g) => {
    const items = JSON.parse(g.items);
    return { id: g.id, nombre: g.nombre, items, kcal: Math.round(items.reduce((a, x) => a + x.kcal, 0)) };
  });
  function usarGuardada(b) {
    const fecha = validarDestino(b);
    const g = guardadas().find((x) => x.id === Number(b.id));
    if (!g) throw new ErrorUso("Esa comida guardada no existe", 404);
    for (const x of g.items) insertar.run(fecha, b.comida, x.nombre, x.gramos, ...NUTRIENTES.map((k) => x[k]), x.alimento_id, "guardada", null);
    return dia(fecha);
  }

  // Resumen de días para Progreso y el resumen diario.
  function resumenDias(desde, hasta) {
    return db.prepare(`SELECT fecha, ${NUTRIENTES.map((k) => `ROUND(SUM(${k}), 1) ${k}`).join(", ")}, COUNT(*) n FROM registro_comida
      WHERE fecha >= ? AND fecha <= ? GROUP BY fecha ORDER BY fecha`).all(desde, hasta);
  }

  const borrados = new Map();
  const n = (m) => Number(m[1]);
  const rutas = [
    ["GET", /^\/api\/perfil$/, () => datosPerfil()],
    ["PUT", /^\/api\/perfil$/, (req, url, b) => guardarPerfil(b)],
    ["GET", /^\/api\/comida$/, (req, url) => dia(url.searchParams.get("fecha") || fechaLocal())],
    ["POST", /^\/api\/comida\/registro$/, (req, url, b) => anadir(b)],
    ["POST", /^\/api\/comida\/lote$/, (req, url, b) => anadirLote(b)],
    ["POST", /^\/api\/comida\/copiar$/, (req, url, b) => copiar(b)],
    ["PUT", /^\/api\/comida\/registro\/(\d+)$/, (req, url, b, m) => editar(n(m), b)],
    ["PUT", /^\/api\/comida\/registro\/(\d+)\/raciones$/, (req, url, b, m) => cambiarRaciones(n(m), b)],
    ["POST", /^\/api\/comida\/registro\/(\d+)\/repetir$/, (req, url, b, m) => repetir(n(m), b)],
    ["GET", /^\/api\/comida\/recientes$/, () => ({ lista: recientes() })],
    ["DELETE", /^\/api\/comida\/registro\/(\d+)$/, (req, url, b, m) => {
      const x = db.prepare("SELECT * FROM registro_comida WHERE id = ?").get(n(m));
      if (!x) throw new ErrorUso("Ese registro no existe", 404);
      db.prepare("DELETE FROM registro_comida WHERE id = ?").run(n(m));
      // Se guarda un rato en memoria para poder deshacer el borrado.
      borrados.set(x.id, x); if (borrados.size > 20) borrados.delete(borrados.keys().next().value);
      return dia(x.fecha);
    }],
    ["POST", /^\/api\/comida\/registro\/(\d+)\/restaurar$/, (req, url, b, m) => {
      const x = borrados.get(n(m));
      if (!x) throw new ErrorUso("Ya no se puede deshacer", 410);
      const cols = Object.keys(x);
      db.prepare(`INSERT INTO registro_comida (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...cols.map((k) => x[k]));
      borrados.delete(x.id);
      return dia(x.fecha);
    }],
    ["GET", /^\/api\/comida\/ia$/, () => ({ modo: modoIA() })],
    ["POST", /^\/api\/comida\/analizar$/, (req, url, b) => analizar(b)],
    ["GET", /^\/api\/fotos\/(.+)$/, foto, true],
    // Borrador descartado: la foto se borra si ningún registro la usa.
    ["DELETE", /^\/api\/fotos\/([\w-]+\/[\w-]+\.jpg)$/, (req, url, b, m) => {
      if (!db.prepare("SELECT 1 FROM registro_comida WHERE foto = ?").get(m[1]) && !db.prepare("SELECT 1 FROM platos WHERE foto = ?").get(m[1])) fs.rmSync(path.join(dirFotos, m[1]), { force: true });
      return { ok: true };
    }],
    ["GET", /^\/api\/alimentos$/, (req, url) => ({ lista: buscarLocal((url.searchParams.get("q") || "").trim()) })],
    ["GET", /^\/api\/alimentos\/fuera$/, async (req, url) => {
      const q = (url.searchParams.get("q") || "").trim();
      if (q.length < 2) return { lista: [] };
      return { lista: await buscarOff(q) };
    }],
    ["POST", /^\/api\/alimentos\/fuera$/, (req, url, b) => filaAlimento(guardarDeFuera({ ...b, ...valores(b), nombre: texto(b.nombre, "el nombre"), marca: texto(b.marca, "la marca", 40, true), codigo: b.codigo && /^\d{6,14}$/.test(b.codigo) ? b.codigo : null, racion: numero(b.racion, "Ración", 0, 5000), origen: "off" }))],
    ["GET", /^\/api\/alimentos\/codigo\/(\d+)$/, (req, url, b, m) => porCodigo(m[1])],
    ["POST", /^\/api\/alimentos$/, (req, url, b) => crearAlimento(b)],
    ["POST", /^\/api\/alimentos\/(\d+)\/favorito$/, (req, url, b, m) => { db.prepare("UPDATE alimentos SET favorito = ? WHERE id = ?").run(b.favorito ? 1 : 0, n(m)); return { ok: true }; }],
    ["DELETE", /^\/api\/alimentos\/(\d+)$/, (req, url, b, m) => { db.prepare("UPDATE alimentos SET activo = 0 WHERE id = ?").run(n(m)); return { ok: true }; }],
    ["GET", /^\/api\/comidas-guardadas$/, () => ({ lista: guardadas() })],
    ["POST", /^\/api\/comidas-guardadas$/, (req, url, b) => guardarComida(b)],
    ["POST", /^\/api\/comidas-guardadas\/usar$/, (req, url, b) => usarGuardada(b)],
    ["DELETE", /^\/api\/comidas-guardadas\/(\d+)$/, (req, url, b, m) => { db.prepare("DELETE FROM comidas_guardadas WHERE id = ?").run(n(m)); return { ok: true }; }],
  ];
  return { rutas, objetivos, resumenDias, pesoActual, perfil, dia, sumarOInsertar };
}
