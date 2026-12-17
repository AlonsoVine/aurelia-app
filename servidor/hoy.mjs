// Lógica del día: qué toca, qué está hecho, progreso y racha. Funciones puras sobre filas de la base.

export const MOMENTOS = ["manana", "tarde", "noche", "cualquiera"];

export function diaSemana(fecha) {
  return new Date(`${fecha}T12:00:00`).getDay(); // 0 = domingo
}

export function sumarDias(fecha, n) {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + n);
  return fechaLocal(d);
}

// El día de Aurelia termina a las 4:00: lo que apuntas de madrugada cuenta para el día anterior.
export const CORTE_DIA = 4;
export const diaDe = (momento) => fechaLocal(new Date(momento.getTime() - CORTE_DIA * 3_600_000));

// Día de una sesión guardada como «AAAA-MM-DD HH:MM:SS» (hora local), con el mismo corte.
export const diaSesion = (inicio) => diaDe(new Date(String(inicio).replace(" ", "T")));

// Sin argumento: la fecha de «hoy» según Aurelia (con el corte de las 4:00). Con una fecha: ese día del calendario.
export function fechaLocal(d) {
  if (d === undefined) return diaDe(new Date());
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Lunes de la semana de esa fecha.
export function lunes(fecha) {
  const ds = diaSemana(fecha);
  return sumarDias(fecha, ds === 0 ? -6 : 1 - ds);
}

export function cumplido(habito, cantidad) {
  if (cantidad == null) return false;
  return cantidad >= (habito.meta ?? 1);
}

// registrosPorHabito: Map<habito_id, Map<fecha, cantidad>>
export function tocaEl(habito, fecha, registrosPorHabito) {
  if (!habito.activo || habito.creado > fecha) return false;
  const dias = habito.dias ? JSON.parse(habito.dias) : null;
  if (dias && dias.length && !dias.includes(diaSemana(fecha))) return false;
  if (habito.veces_semana) {
    const regs = registrosPorHabito.get(habito.id);
    if (regs && cumplido(habito, regs.get(fecha))) return true;
    const ini = lunes(fecha);
    let hechas = 0;
    for (let f = ini; f < fecha; f = sumarDias(f, 1)) if (regs && cumplido(habito, regs.get(f))) hechas++;
    return hechas < habito.veces_semana;
  }
  return true;
}

export function agruparRegistros(registros) {
  const m = new Map();
  for (const r of registros) {
    if (!m.has(r.habito_id)) m.set(r.habito_id, new Map());
    m.get(r.habito_id).set(r.fecha, r.cantidad);
  }
  return m;
}

export function resumenDia(habitos, registrosPorHabito, fecha) {
  const toca = habitos.filter((h) => tocaEl(h, fecha, registrosPorHabito));
  const hechos = toca.filter((h) => cumplido(h, registrosPorHabito.get(h.id)?.get(fecha))).length;
  return { total: toca.length, hechos, completo: toca.length > 0 && hechos === toca.length };
}

// Días seguidos con todo hecho. Hoy suma si ya está completo, pero no rompe la racha si aún no.
// Los días sin nada programado ni suman ni rompen.
export function calcularRacha(habitos, registrosPorHabito, hoy, limite = 730) {
  let racha = 0;
  for (let i = 0; i < limite; i++) {
    const f = sumarDias(hoy, -i);
    const r = resumenDia(habitos, registrosPorHabito, f);
    if (r.total === 0) {
      if (!habitos.some((h) => h.creado <= f)) break;
      continue;
    }
    if (r.completo) racha++;
    else if (i > 0) break;
  }
  return racha;
}

export function mejorRacha(habitos, registrosPorHabito, hoy, limite = 730) {
  let mejor = 0, actual = 0;
  for (let i = limite - 1; i >= 0; i--) {
    const f = sumarDias(hoy, -i);
    const r = resumenDia(habitos, registrosPorHabito, f);
    if (r.total === 0) continue;
    if (r.completo) { actual++; mejor = Math.max(mejor, actual); } else if (i > 0) actual = 0;
  }
  return mejor;
}
