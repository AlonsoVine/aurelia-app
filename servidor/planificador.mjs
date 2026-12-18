// Plan de entreno diseñado por Claude a partir de una entrevista breve: objetivo, nivel, días, tiempo, lugar,
// material y limitaciones, más tu perfil (sexo, edad, altura, peso). Claude elige ejercicios de la biblioteca;
// el servidor descarta lo que no exista. Se devuelve un borrador: tú lo revisas, lo corriges y lo guardas.
import { ErrorUso, texto, numero } from "./api.mjs";
import { leerAjuste, guardarAjuste } from "./db.mjs";
import { fechaLocal } from "./hoy.mjs";
import { modoIA, pedir, SinIA } from "./vision.mjs";

export const OBJETIVOS = { grasa: "Perder grasa", musculo: "Ganar músculo", fuerza: "Ganar fuerza", forma: "Ponerme en forma y tener salud", resistencia: "Mejorar la resistencia" };
export const NIVELES = { empiezo: "Empiezo o vuelvo tras mucho tiempo", medio: "Entreno con algo de constancia", avanzado: "Llevo años entrenando en serio" };
export const LUGARES = { gimnasio: "Gimnasio", casa_material: "Casa con algo de material", casa: "Casa sin material" };

const SISTEMA = `Eres un entrenador personal titulado y con años de experiencia (fuerza, hipertrofia, pérdida de grasa y salud).
Diseñas un plan semanal de entreno para una persona a partir de su entrevista y su perfil.
Usa SOLO ejercicios de la lista que te llega (por su id exacto). Ajusta volumen e intensidad a su nivel, días y minutos:
cada sesión debe durar lo que dice (cuenta ~45 s por serie más su descanso). Empieza cada día con 1-2 ejercicios de calentamiento
(grupo "Calentamiento") y respeta sus lesiones o limitaciones (evita lo que las cargue). Básicos primero, aislamiento después.
Si conviene, usa superseries: los dos ejercicios del par llevan el mismo grupo ("Superserie A") y el primero descanso 0.
Responde SOLO con un objeto JSON, sin texto antes ni después:
{"nombre":"Nombre corto del plan","estilo":"musculos"|"superseries"|"bloques","semanas":4,
 "descripcion":"Una o dos frases: qué busca y cómo progresar.",
 "dias":[{"nombre":"Pecho, hombro y tríceps","ejercicios":[{"id":"Barbell_Bench_Press_-_Medium_Grip","series":4,"reps":"6-8","descanso":150,"grupo":"Pecho","kg":null}]}],
 "nota":"Explicación breve para la persona: por qué este reparto y qué vigilar."}
"reps" es un número o un rango ("8-12"); en planchas y ejercicios por tiempo, segundos. "kg" solo si puedes orientar un peso de partida prudente; si no, null.
"semanas": cuántas semanas seguir el plan antes de cambiar (entre 2 y 8).
Si te llega tu plan anterior con una corrección, rehaz el plan completo aplicándola.`;

function limpiarPlan(textoR, existe) {
  const t = String(textoR).replace(/```(?:json)?/g, "");
  const ini = t.indexOf("{"), fin = t.lastIndexOf("}");
  if (ini < 0 || fin < ini) throw new Error("La respuesta no trae JSON");
  const r = JSON.parse(t.slice(ini, fin + 1));
  const dias = (Array.isArray(r.dias) ? r.dias : []).slice(0, 7).map((d, i) => ({
    nombre: String(d.nombre || `Día ${i + 1}`).slice(0, 60),
    ejercicios: (Array.isArray(d.ejercicios) ? d.ejercicios : []).filter((x) => existe(String(x.id))).slice(0, 14).map((x) => {
      const reps = String(x.reps ?? "8-12").trim();
      return {
        ejercicio_id: String(x.id), series: Math.max(1, Math.min(10, Math.round(Number(x.series) || 3))),
        reps: /^\d{1,3}(-\d{1,3})?$/.test(reps) ? reps : "8-12",
        descanso: Math.max(0, Math.min(300, Math.round(Number(x.descanso) || 0))),
        grupo: x.grupo ? String(x.grupo).slice(0, 40) : null,
        peso: Number(x.kg) > 0 && Number(x.kg) < 500 ? Math.round(Number(x.kg) * 2) / 2 : null,
      };
    }),
  })).filter((d) => d.ejercicios.length);
  if (!dias.length) throw new Error("El plan llegó sin ejercicios válidos");
  return {
    nombre: String(r.nombre || "Mi plan").slice(0, 60), estilo: ["musculos", "superseries", "bloques"].includes(r.estilo) ? r.estilo : "musculos",
    semanas: Math.max(1, Math.min(12, Math.round(Number(r.semanas) || 4))), descripcion: r.descripcion ? String(r.descripcion).slice(0, 300) : null,
    nota: r.nota ? String(r.nota).slice(0, 600) : null, dias,
  };
}

const edadDe = (n, hoy) => (n ? Math.floor((new Date(hoy) - new Date(n)) / 31557600000) : null);

export function crearPlanificador(db, entreno, { pedirClaude = null } = {}) {
  const hayIA = () => !!pedirClaude || modoIA() !== "no";
  const preguntar = pedirClaude || ((sistema, contenido) => pedir(modoIA(), sistema, contenido, 150_000));
  const existe = (id) => !!db.prepare("SELECT 1 FROM ejercicios WHERE id = ?").get(id);

  function entrevista(b) {
    const e = {
      objetivo: OBJETIVOS[b.objetivo] ? b.objetivo : null, nivel: NIVELES[b.nivel] ? b.nivel : null,
      dias: numero(b.dias, "Días", 1, 7), minutos: numero(b.minutos, "Minutos", 15, 180),
      lugar: LUGARES[b.lugar] ? b.lugar : null, material: texto(b.material, "el material", 200, true),
      limitaciones: texto(b.limitaciones, "las limitaciones", 300, true), otros: texto(b.otros, "lo que quieras añadir", 300, true),
    };
    if (!e.objetivo) throw new ErrorUso("Elige tu objetivo");
    if (!e.nivel) throw new ErrorUso("Elige tu nivel");
    if (!e.dias) throw new ErrorUso("Di cuántos días puedes entrenar");
    if (!e.minutos) throw new ErrorUso("Di cuánto tiempo tienes por sesión");
    if (!e.lugar) throw new ErrorUso("Di dónde vas a entrenar");
    return e;
  }

  // Ejercicios que Claude puede usar: los de fuerza (y algo de cardio y movilidad para calentar), según el lugar y el nivel.
  function candidatos(e) {
    let filas = db.prepare("SELECT id, nombre, primarios, material, nivel, categoria, casa FROM ejercicios").all()
      .filter((x) => ["fuerza", "powerlifting", "cardio", "pliometría"].includes(x.categoria) || (x.categoria === "estiramiento" && /circles|swing|rotation/i.test(x.id)));
    if (e.lugar === "casa") filas = filas.filter((x) => x.material === "peso corporal" || x.casa && !x.material);
    if (e.lugar === "casa_material") filas = filas.filter((x) => x.casa || ["mancuernas", "kettlebell", "bandas", "peso corporal", "fitball"].includes(x.material));
    if (e.nivel === "empiezo") filas = filas.filter((x) => x.nivel !== "experto");
    return filas.map((x) => `${x.id}|${x.nombre}|${JSON.parse(x.primarios).join(",")}|${x.material || "-"}`).join("\n");
  }

  function persona() {
    const p = leerAjuste(db, "perfil", {});
    let peso = p.peso_inicial ?? null;
    try { peso = db.prepare("SELECT kg FROM pesos ORDER BY fecha DESC LIMIT 1").get()?.kg ?? peso; } catch { /* sin tabla de pesos */ }
    const edad = edadDe(p.nacimiento, fechaLocal());
    return [p.sexo && `Sexo: ${p.sexo}`, edad && `Edad: ${edad} años`, p.altura && `Altura: ${p.altura} cm`, peso && `Peso: ${peso} kg`, p.peso_ideal && `Peso objetivo: ${p.peso_ideal} kg`]
      .filter(Boolean).join(". ") || "Sin datos de perfil.";
  }

  async function generar(b) {
    if (!hayIA()) throw new ErrorUso("Claude está apagado en este servidor: crea el plan a mano con «Nuevo plan».", 503);
    const e = entrevista(b);
    guardarAjuste(db, "entrevista_entreno", e);
    const correccion = texto(b.correccion, "la corrección", 400, true);
    const partes = [
      `Perfil: ${persona()}`,
      `Entrevista:\n- Objetivo: ${OBJETIVOS[e.objetivo]}\n- Nivel: ${NIVELES[e.nivel]}\n- Días por semana: ${e.dias}\n- Minutos por sesión: ${e.minutos}\n- Dónde: ${LUGARES[e.lugar]}`
        + (e.material ? `\n- Material: ${e.material}` : "") + (e.limitaciones ? `\n- Lesiones o limitaciones: ${e.limitaciones}` : "") + (e.otros ? `\n- Además: ${e.otros}` : ""),
    ];
    if (b.anterior && correccion) partes.push(`Tu plan anterior:\n${JSON.stringify(b.anterior).slice(0, 12000)}\n\nCorrección: ${correccion}`);
    partes.push(`Ejercicios disponibles (id|nombre|músculos|material):\n${candidatos(e)}`);
    let r;
    try { r = await preguntar(SISTEMA, [{ type: "text", text: partes.join("\n\n") }]); }
    catch (err) { throw new ErrorUso(err instanceof SinIA ? err.message : `Claude no pudo diseñar el plan: ${err.message}`, err instanceof SinIA ? 503 : 502); }
    let plan;
    try { plan = limpiarPlan(r, existe); } catch (err) { throw new ErrorUso(`No entendí el plan de Claude: ${err.message}. Prueba otra vez.`, 502); }
    const nombres = new Map(db.prepare("SELECT id, nombre FROM ejercicios").all().map((x) => [x.id, x.nombre]));
    for (const d of plan.dias) for (const x of d.ejercicios) x.nombre = nombres.get(x.ejercicio_id);
    return plan;
  }

  // Guardar el borrador: un plan nuevo con sus días. Apagado salvo que se pida empezarlo esta semana.
  function guardar(b) {
    const plan = b.plan;
    if (!plan || !Array.isArray(plan.dias) || !plan.dias.length) throw new ErrorUso("No hay plan que guardar");
    const { id } = entreno.guardarPlan(null, { nombre: plan.nombre, estilo: plan.estilo, semanas: plan.semanas, descripcion: plan.descripcion });
    db.prepare("UPDATE planes SET en_rotacion = 0 WHERE id = ?").run(id);
    for (const d of plan.dias) entreno.guardarEntreno(null, { nombre: texto(d.nombre, "el día", 60), lugar: /casa/.test(b.lugar || "") ? "casa" : "gimnasio", plan_id: id, ejercicios: d.ejercicios });
    if (b.empezar) entreno.empezarPlan(id);
    return { id };
  }

  return [
    ["GET", /^\/api\/planes\/entrevista$/, () => ({ ia: hayIA(), objetivos: OBJETIVOS, niveles: NIVELES, lugares: LUGARES, ultima: leerAjuste(db, "entrevista_entreno", null) })],
    ["POST", /^\/api\/planes\/generar$/, (req, url, b) => generar(b)],
    ["POST", /^\/api\/planes\/borrador$/, (req, url, b) => guardar(b)],
  ];
}
