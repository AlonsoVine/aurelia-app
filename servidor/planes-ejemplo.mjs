// Planes de entreno de partida (editables y borrables). Cada ejercicio: [id, series, reps, descanso, grupo, kg].
// En superseries, el primero del par lleva descanso 0: se pasa al segundo sin parar.
// Cada día está pensado para durar ~1 hora (cuenta ~45 s por serie más su descanso); los de superseries, ~45 min.
// kg: peso orientativo para la primera sesión de un adulto con algo de experiencia,
// por lo bajo. En mancuernas es el peso de cada una. Sin kg: peso corporal o tiempo. Tras la primera sesión
// manda lo que hiciste de verdad (la progresión parte de ahí).
// rotacion: false → el plan existe pero no entra en el turno de semanas hasta que lo actives.
export const PLANES_EJEMPLO = [
  {
    nombre: "Fuerza por músculos", estilo: "musculos", semanas: 1,
    descripcion: "Tres días, cada uno centrado en sus grupos musculares. Básicos pesados primero y aislamiento al final.",
    dias: [
      { nombre: "Pecho, hombro y tríceps", ejercicios: [
        ["Arm_Circles", 2, "15", 30, "Calentamiento"],
        ["Barbell_Bench_Press_-_Medium_Grip", 4, "6-8", 150, "Pecho", 60], ["Incline_Dumbbell_Press", 3, "8-10", 120, "Pecho", 22],
        ["Cable_Crossover", 3, "12-15", 60, "Pecho", 15],
        ["Barbell_Shoulder_Press", 3, "8-10", 120, "Hombro", 35], ["Side_Lateral_Raise", 4, "12-15", 45, "Hombro", 8], ["Reverse_Flyes", 3, "12-15", 45, "Hombro posterior", 8],
        ["Triceps_Pushdown_-_Rope_Attachment", 3, "10-12", 60, "Tríceps", 20], ["Lying_Triceps_Press", 3, "10-12", 60, "Tríceps", 20],
      ] },
      { nombre: "Espalda y bíceps", ejercicios: [
        ["Arm_Circles", 2, "15", 30, "Calentamiento"],
        ["Pullups", 4, "6-10", 150, "Espalda"], ["Bent_Over_Barbell_Row", 4, "8-10", 120, "Espalda", 50], ["Seated_Cable_Rows", 3, "10-12", 90, "Espalda", 50],
        ["Close-Grip_Front_Lat_Pulldown", 3, "10-12", 75, "Espalda", 45], ["Hyperextensions_Back_Extensions", 3, "12-15", 60, "Lumbar"],
        ["Face_Pull", 3, "15", 45, "Hombro posterior", 15],
        ["EZ-Bar_Curl", 3, "8-12", 60, "Bíceps", 25], ["Hammer_Curls", 3, "10-12", 60, "Bíceps", 12],
      ] },
      { nombre: "Pierna", ejercicios: [
        ["Bicycling_Stationary", 1, "10", 0, "Calentamiento"],
        ["Barbell_Squat", 4, "6-8", 180, "Cuádriceps", 70], ["Leg_Press", 3, "10-12", 120, "Cuádriceps", 120], ["Leg_Extensions", 3, "12-15", 60, "Cuádriceps", 35],
        ["Romanian_Deadlift", 3, "8-10", 120, "Isquios y glúteo", 60], ["Lying_Leg_Curls", 3, "10-12", 60, "Isquios y glúteo", 30],
        ["Standing_Calf_Raises", 4, "12-15", 45, "Gemelos", 60], ["Plank", 3, "45", 45, "Abdomen"], ["Hanging_Leg_Raise", 3, "10-12", 60, "Abdomen"],
      ] },
    ],
  },
  {
    nombre: "Superseries", estilo: "superseries", semanas: 1,
    descripcion: "Tres días con ejercicios por parejas, sin descanso entre los dos. Más densidad: buen trabajo en unos 45 minutos.",
    dias: [
      { nombre: "Pecho, espalda y brazos", ejercicios: [
        ["Dumbbell_Bench_Press", 4, "8-10", 0, "Superserie A", 24], ["One-Arm_Dumbbell_Row", 4, "8-10", 120, "Superserie A", 24],
        ["Arnold_Dumbbell_Press", 3, "10-12", 0, "Superserie B", 14], ["Wide-Grip_Lat_Pulldown", 3, "10-12", 120, "Superserie B", 50],
        ["Incline_Cable_Flye", 3, "12-15", 0, "Superserie C", 12], ["Reverse_Flyes", 3, "12-15", 90, "Superserie C", 8],
        ["Dips_-_Triceps_Version", 3, "8-12", 0, "Superserie D"], ["Dumbbell_Bicep_Curl", 3, "10-12", 90, "Superserie D", 12],
      ] },
      { nombre: "Pierna y glúteo", ejercicios: [
        ["Bicycling_Stationary", 1, "8", 0, "Calentamiento"],
        ["Goblet_Squat", 4, "10-12", 0, "Superserie A", 24], ["Lying_Leg_Curls", 4, "10-12", 120, "Superserie A", 30],
        ["Dumbbell_Lunges", 4, "10-12", 0, "Superserie B", 14], ["Barbell_Hip_Thrust", 4, "8-12", 120, "Superserie B", 60],
        ["Romanian_Deadlift", 3, "10", 0, "Superserie C", 50], ["Hanging_Leg_Raise", 3, "10", 90, "Superserie C"],
        ["Standing_Calf_Raises", 3, "15", 0, "Superserie D", 60], ["Plank", 3, "45", 60, "Superserie D"],
      ] },
      { nombre: "Cuerpo completo", ejercicios: [
        ["Rope_Jumping", 1, "3", 0, "Calentamiento"],
        ["Barbell_Squat", 4, "8-10", 0, "Superserie A", 60], ["Pullups", 4, "6-10", 120, "Superserie A"],
        ["Incline_Dumbbell_Press", 3, "8-10", 0, "Superserie B", 20], ["Seated_Cable_Rows", 3, "10-12", 120, "Superserie B", 45],
        ["Romanian_Deadlift", 3, "10", 0, "Superserie C", 50], ["Barbell_Shoulder_Press", 3, "8-10", 120, "Superserie C", 30],
        ["Side_Lateral_Raise", 3, "12-15", 0, "Superserie D", 8], ["Hammer_Curls", 3, "10-12", 60, "Superserie D", 12],
        ["Rope_Jumping", 1, "5", 0, "Final"],
      ] },
    ],
  },
  {
    nombre: "Máquinas y polea", estilo: "musculos", semanas: 1, rotacion: false,
    descripcion: "Tres días casi todo en máquina: movimientos guiados, fáciles de aprender y suaves con las articulaciones. Bueno para semanas de poca energía o para volver tras un parón.",
    dias: [
      { nombre: "Pecho y espalda", ejercicios: [
        ["Arm_Circles", 2, "15", 30, "Calentamiento"],
        ["Leverage_Chest_Press", 4, "8-12", 90, "Pecho", 50], ["Leverage_Incline_Chest_Press", 3, "10-12", 90, "Pecho", 40], ["Butterfly", 3, "12-15", 60, "Pecho", 35],
        ["Wide-Grip_Lat_Pulldown", 4, "8-12", 90, "Espalda", 50], ["Leverage_Iso_Row", 3, "10-12", 90, "Espalda", 40],
        ["Straight-Arm_Pulldown", 3, "12-15", 60, "Espalda", 20], ["Hyperextensions_Back_Extensions", 3, "12-15", 60, "Lumbar"],
        ["Cable_Crossover", 3, "12-15", 60, "Pecho", 15], ["Face_Pull", 3, "15", 45, "Hombro posterior", 15],
      ] },
      { nombre: "Pierna y glúteo", ejercicios: [
        ["Bicycling_Stationary", 1, "10", 0, "Calentamiento"],
        ["Leg_Press", 4, "10-12", 120, "Cuádriceps", 120], ["Hack_Squat", 3, "10-12", 120, "Cuádriceps", 40], ["Leg_Extensions", 3, "12-15", 60, "Cuádriceps", 35],
        ["Lying_Leg_Curls", 3, "10-12", 60, "Isquios y glúteo", 30], ["Glute_Kickback", 3, "12-15", 45, "Isquios y glúteo"], ["Hyperextensions_Back_Extensions", 3, "12-15", 60, "Isquios y glúteo"],
        ["Calf_Press_On_The_Leg_Press_Machine", 4, "12-15", 45, "Gemelos", 100], ["Ab_Crunch_Machine", 3, "12-15", 45, "Abdomen", 30], ["Plank", 3, "45", 45, "Abdomen"],
      ] },
      { nombre: "Hombro y brazos", ejercicios: [
        ["Arm_Circles", 2, "15", 30, "Calentamiento"],
        ["Machine_Shoulder_Military_Press", 4, "8-12", 90, "Hombro", 30], ["Side_Lateral_Raise", 4, "12-15", 45, "Hombro", 8],
        ["Reverse_Machine_Flyes", 3, "12-15", 45, "Hombro posterior", 25], ["Dumbbell_Shrug", 3, "12-15", 60, "Trapecio", 26],
        ["Machine_Bicep_Curl", 3, "10-12", 60, "Bíceps", 25], ["Cable_Preacher_Curl", 3, "12", 60, "Bíceps", 15],
        ["Machine_Triceps_Extension", 3, "10-12", 60, "Tríceps", 25], ["Dip_Machine", 3, "10-12", 60, "Tríceps", 40], ["Triceps_Pushdown_-_Rope_Attachment", 3, "12", 60, "Tríceps", 20],
      ] },
    ],
  },
  {
    nombre: "Semana corta", estilo: "bloques", semanas: 1, rotacion: false,
    descripcion: "Dos días de cuerpo entero para semanas con poco tiempo: un bloque de fuerza con los básicos, otro de accesorios y un final cardiometabólico corto.",
    dias: [
      { nombre: "Cuerpo completo A", ejercicios: [
        ["Rope_Jumping", 1, "3", 0, "Calentamiento"],
        ["Barbell_Squat", 4, "5-8", 180, "Fuerza", 70], ["Barbell_Bench_Press_-_Medium_Grip", 4, "5-8", 150, "Fuerza", 60],
        ["Bent_Over_Barbell_Row", 3, "8-10", 90, "Accesorios", 50], ["Dumbbell_Lunges", 3, "10-12", 90, "Accesorios", 12],
        ["Side_Lateral_Raise", 3, "12-15", 45, "Accesorios", 8], ["Hammer_Curls", 3, "10-12", 60, "Accesorios", 12], ["Plank", 3, "45", 45, "Accesorios"],
        ["Farmers_Walk", 3, "40", 60, "Final", 24],
      ] },
      { nombre: "Cuerpo completo B", ejercicios: [
        ["Rope_Jumping", 1, "3", 0, "Calentamiento"],
        ["Barbell_Deadlift", 4, "5", 180, "Fuerza", 80], ["Barbell_Shoulder_Press", 4, "6-8", 150, "Fuerza", 35],
        ["Wide-Grip_Lat_Pulldown", 3, "8-12", 90, "Accesorios", 50], ["Incline_Dumbbell_Press", 3, "8-12", 90, "Accesorios", 20],
        ["Triceps_Pushdown_-_Rope_Attachment", 3, "10-12", 60, "Accesorios", 20], ["Hanging_Leg_Raise", 3, "10-12", 60, "Accesorios"],
        ["One-Arm_Kettlebell_Swings", 3, "15", 60, "Final", 16],
      ] },
    ],
  },
];
