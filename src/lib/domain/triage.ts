// Motor de triaje DETERMINISTA.
// La IA solo extrae y gradúa síntomas; el nivel de alerta lo deciden estas reglas,
// que son auditables y configurables por el servicio. Los umbrales por defecto siguen
// la herramienta de triaje telefónico de UKONS (v3), CTCAE v5, la guía IC-OS de cardio-oncología
// y las fichas técnicas de los fármacos. Deben validarse con el equipo clínico antes de cualquier uso real.
// Cada regla, con su fuente, está descrita en RULES (abajo) y se publica en la página /reglas.

import { SYMPTOMS } from "./symptoms";
import type {
  Measurements,
  Report,
  SymptomEntry,
  SymptomId,
  TriageLevel,
  TriageReason,
  TriageResult,
} from "./types";

export interface TriageConfig {
  /** Fiebre en paciente con tratamiento oncológico (UKONS: 37,5 ºC o más). */
  feverC: number;
  /** Temperatura baja que también exige valoración urgente (UKONS: por debajo de 36 ºC). */
  hypothermiaC: number;
  bpRed: { systolic: number; diastolic: number };
  bpAmber: { systolic: number; diastolic: number };
  /** Días consecutivos con el mismo síntoma (grado ≥1) que generan ámbar por persistencia. */
  persistenceDays: number;
  /** Número de motivos en ámbar a partir del cual se escala a rojo (UKONS: 2). 0 = desactivado. */
  amberEscalation: number;
}

export const DEFAULT_CONFIG: TriageConfig = {
  feverC: 37.5,
  hypothermiaC: 36,
  bpRed: { systolic: 180, diastolic: 110 },
  bpAmber: { systolic: 160, diastolic: 100 },
  persistenceDays: 3,
  amberEscalation: 2,
};

/** Contexto clínico del paciente que cambia cómo se interpretan algunos síntomas. */
export interface TriageContext {
  /** El esquema incluye inmunoterapia (pembrolizumab, nivolumab, ipilimumab, avelumab…). */
  immunotherapy?: boolean;
}

const RANK: Record<TriageLevel, number> = { verde: 0, ambar: 1, rojo: 2 };

export function maxLevel(a: TriageLevel, b: TriageLevel): TriageLevel {
  return RANK[a] >= RANK[b] ? a : b;
}

export function compareLevel(a: TriageLevel, b: TriageLevel): number {
  return RANK[b] - RANK[a];
}

const ACTIONS: Record<TriageLevel, string> = {
  rojo: "Contactar hoy con el paciente. Valorar derivación a urgencias y suspensión temporal del tratamiento según protocolo del servicio.",
  ambar: "Llamar al paciente en 24 h. Revisar medidas de soporte y comentar con oncología la necesidad de ajustar dosis.",
  verde: "Sin acción. Reforzar autocuidados y seguir con el registro diario.",
};

/** Síntomas ante los que el paciente debe llamar al 112 o ir a urgencias sin esperar a la llamada. */
export const EMERGENCY: SymptomId[] = ["dolor_toracico", "disnea", "confusion"];

/** El paciente debe llamar al 112 ahora, sin esperar a que le llamen. */
export function isEmergency(symptoms: { id: SymptomId }[]): boolean {
  return symptoms.some((s) => EMERGENCY.includes(s.id));
}
const EMERGENCY_ACTION =
  "Indicar al paciente que llame al 112 o acuda a urgencias ahora. Suspender el tratamiento oral hasta la valoración (UKONS).";

/**
 * Evalúa un registro nuevo.
 * @param history registros anteriores del mismo paciente (cualquier orden), para persistencia y evolución.
 */
export function triage(
  symptoms: SymptomEntry[],
  measurements: Measurements,
  history: Pick<Report, "createdAt" | "symptoms">[] = [],
  config: TriageConfig = DEFAULT_CONFIG,
  now: Date = new Date(),
  context: TriageContext = {},
): TriageResult {
  const reasons: TriageReason[] = [];
  const previous = lastGrades(history, now);
  const present = symptoms.filter((s) => s.grade > 0);
  const label = (id: SymptomId) => SYMPTOMS[id].label;

  for (const s of present) {
    const def = SYMPTOMS[s.id];
    const before = previous.get(s.id);
    const trend = before !== undefined && s.grade > before ? `, antes grado ${before}` : "";

    if (def.redFlag) {
      reasons.push({ level: "rojo", rule: `alarma.${s.id}`, text: `${def.label}: síntoma de alarma` });
    } else if (s.grade >= 3) {
      reasons.push({ level: "rojo", rule: `grado3.${s.id}`, text: `${def.label} grado ${s.grade}${trend}` });
    } else if (context.immunotherapy && (s.id === "diarrea" || s.id === "fatiga") && s.grade >= 2) {
      reasons.push({
        level: "rojo",
        rule: `inmunoterapia.${s.id}`,
        text: `${def.label} grado ${s.grade} con inmunoterapia: descartar toxicidad inmunomediada`,
      });
    } else if (s.grade === 2) {
      reasons.push({ level: "ambar", rule: `grado2.${s.id}`, text: `${def.label} grado 2${trend}` });
    } else if (context.immunotherapy && s.id === "diarrea") {
      reasons.push({ level: "ambar", rule: "inmunoterapia.diarrea", text: "Diarrea con inmunoterapia" });
    }
  }

  const { temperature, systolic, diastolic, missedDose, feverReported } = measurements;
  if (temperature !== undefined) {
    const t = `${temperature.toFixed(1).replace(".", ",")} ºC`;
    if (temperature >= config.feverC) {
      reasons.push({ level: "rojo", rule: "fiebre", text: `Fiebre de ${t}` });
    } else if (temperature < config.hypothermiaC) {
      reasons.push({ level: "rojo", rule: "hipotermia", text: `Temperatura baja: ${t}` });
    }
  } else if (feverReported) {
    // Fiebre referida sin termómetro: en oncología se trata como fiebre hasta que se demuestre lo contrario.
    reasons.push({ level: "rojo", rule: "fiebre.referida", text: "Dice tener fiebre o escalofríos, sin temperatura medida" });
  }
  if (systolic !== undefined && diastolic !== undefined) {
    const bp = `${systolic}/${diastolic} mmHg`;
    const red = systolic >= config.bpRed.systolic || diastolic >= config.bpRed.diastolic;
    const amber = systolic >= config.bpAmber.systolic || diastolic >= config.bpAmber.diastolic;
    const neuro = present.some((s) => s.id === "cefalea" || s.id === "vision" || s.id === "confusion");
    if (red) {
      reasons.push({ level: "rojo", rule: "hta.grave", text: `Tensión muy alta: ${bp}` });
    } else if (amber && neuro) {
      reasons.push({ level: "rojo", rule: "hta.sintomas", text: `Tensión alta (${bp}) con dolor de cabeza o síntomas neurológicos` });
    } else if (amber) {
      reasons.push({ level: "ambar", rule: "hta", text: `Tensión alta: ${bp}` });
    }
  }
  if (missedDose) {
    reasons.push({ level: "ambar", rule: "adherencia", text: "Ha dejado o se ha saltado tomas del tratamiento" });
  }
  if (measurements.uninterpreted) {
    // Nunca verde por no entenderlo: lo que Kairo no sabe graduar lo lee una persona.
    reasons.push({
      level: "ambar",
      rule: "relato.sin_interpretar",
      text: "Kairo no ha podido interpretar del todo el relato: leer el texto original",
    });
  }

  // Persistencia: la idea original de OncoRen. Un síntoma leve que no se va también importa.
  for (const s of present) {
    if (SYMPTOMS[s.id].redFlag) continue;
    const streak = consecutiveDays(s.id, history, now) + 1; // +1 = hoy
    if (streak < config.persistenceDays) continue;
    // Si el síntoma ya tiene motivo, se añade la duración a ese motivo en lugar de duplicarlo.
    const existing = reasons.find((r) => r.rule.endsWith(`.${s.id}`));
    if (existing) {
      existing.text += `, ${streak} días seguidos`;
      continue;
    }
    reasons.push({ level: "ambar", rule: `persistencia.${s.id}`, text: `${label(s.id)} ${streak} días seguidos` });
  }

  // UKONS: dos o más motivos en ámbar se escalan a rojo. La persistencia de síntomas leves y el relato
  // sin interpretar no cuentan: son reglas propias de Kairo para que nada se pierda, no ámbares de UKONS.
  const ambers = reasons.filter(
    (r) => r.level === "ambar" && !r.rule.startsWith("persistencia.") && !r.rule.startsWith("relato."),
  );
  if (config.amberEscalation > 0 && ambers.length >= config.amberEscalation && !reasons.some((r) => r.level === "rojo")) {
    reasons.unshift({
      level: "rojo",
      rule: "escalado.ambar",
      text: `${ambers.length} motivos en ámbar a la vez: se escala a rojo`,
    });
  }

  const level = reasons.reduce<TriageLevel>((acc, r) => maxLevel(acc, r.level), "verde");
  reasons.sort((a, b) => compareLevel(a.level, b.level));
  const emergency = present.some((s) => EMERGENCY.includes(s.id));
  return { level, reasons, suggestedAction: emergency ? EMERGENCY_ACTION : ACTIONS[level] };
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Grado de cada síntoma en el registro anterior más reciente (los que no aparecen, grado 0). */
function lastGrades(history: Pick<Report, "createdAt" | "symptoms">[], now: Date): Map<SymptomId, number> {
  const before = history
    .filter((r) => new Date(r.createdAt).getTime() < now.getTime())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const map = new Map<SymptomId, number>();
  if (!before) return map;
  for (const s of before.symptoms) map.set(s.id, s.grade);
  for (const id of Object.keys(SYMPTOMS) as SymptomId[]) if (!map.has(id)) map.set(id, 0);
  return map;
}

/** Cuenta los días consecutivos inmediatamente anteriores a `now` en los que aparece el síntoma. */
function consecutiveDays(
  id: SymptomEntry["id"],
  history: Pick<Report, "createdAt" | "symptoms">[],
  now: Date,
): number {
  const days = new Set(
    history
      .filter((r) => r.symptoms.some((s) => s.id === id && s.grade >= 1))
      .map((r) => dayKey(new Date(r.createdAt))),
  );
  let count = 0;
  const cursor = new Date(now);
  for (;;) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!days.has(dayKey(cursor))) break;
    count++;
  }
  return count;
}

// ── Reglas publicadas ────────────────────────────────────────────────────────
// Descripción legible de cada regla con su fuente. Se muestra en /reglas para que el servicio la audite.

export interface RuleSource {
  label: string;
  url: string;
}

export interface RuleDoc {
  code: string;
  level: TriageLevel;
  title: string;
  detail: string;
  sources: RuleSource[];
  isNew?: boolean;
}

export const SOURCES = {
  ukons: {
    label: "UKONS, herramienta de triaje telefónico 24 h, versión 3 (2024)",
    url: "https://www.ukons.org/site/assets/files/1224/ukons_triage_tool_poster_a3_v3_final.pdf",
  },
  ctcae: {
    label: "NCI CTCAE v5: grados de hipertensión",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8451955/table/T2",
  },
  icos: {
    label: "Definiciones de hipertensión en cáncer (IC-OS 2022), Hypertension 2023",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10602651/table/T1",
  },
  basch: {
    label: "Basch et al., J Clin Oncol 2016: alertas por síntoma grave o que empeora",
    url: "https://doi.org/10.1200/JCO.2015.63.0830",
  },
  pazopanib: {
    label: "Pazopanib: advertencia de hepatotoxicidad grave (ficha técnica)",
    url: "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=9f7ea520-a152-401e-b1f7-b5ef8c7a2239",
  },
  pres: {
    label: "Síndrome de encefalopatía posterior reversible en pacientes con cáncer, The Oncologist 2015",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4492224",
  },
  greer: {
    label: "Greer et al., The Oncologist 2016: adherencia a tratamientos oncológicos orales",
    url: "https://doi.org/10.1634/theoncologist.2015-0405",
  },
} satisfies Record<string, RuleSource>;

export const RULES: RuleDoc[] = [
  {
    code: "alarma",
    level: "rojo",
    title: "Síntomas de alarma",
    detail:
      "Sangrado, falta de aire, dolor en el pecho, confusión o convulsiones, alteración nueva de la vista y ojos amarillos u orina oscura. Cualquier grado es rojo. Ante dolor en el pecho, falta de aire o confusión, la acción es llamar al 112 o ir a urgencias.",
    sources: [SOURCES.ukons, SOURCES.pres, SOURCES.pazopanib],
  },
  {
    code: "grado3",
    level: "rojo",
    title: "Cualquier síntoma de grado 3 o 4",
    detail: "Grado PRO-CTCAE asignado a partir de lo que cuenta el paciente.",
    sources: [SOURCES.basch, SOURCES.ukons],
  },
  {
    code: "fiebre",
    level: "rojo",
    title: "Temperatura de 37,5 ºC o más, o por debajo de 36 ºC",
    detail: "Umbral de UKONS para pacientes en tratamiento oncológico, oral o intravenoso.",
    sources: [SOURCES.ukons],
  },
  {
    code: "fiebre.referida",
    level: "rojo",
    title: "Dice tener fiebre o escalofríos y no da la temperatura",
    detail:
      "Kairo le pide que se ponga el termómetro. Si no puede medirla, se trata como fiebre: en tratamiento oncológico no se espera a confirmarla.",
    sources: [SOURCES.ukons],
    isNew: true,
  },
  {
    code: "hta.grave",
    level: "rojo",
    title: "Tensión de 180/110 mmHg o más",
    detail: "Umbral a partir del cual la guía de cardio-oncología plantea suspender el tratamiento oncológico.",
    sources: [SOURCES.icos],
  },
  {
    code: "hta.sintomas",
    level: "rojo",
    title: "Tensión de 160/100 mmHg o más con dolor de cabeza, alteración de la vista o confusión",
    detail:
      "Los antiangiogénicos (sunitinib, axitinib, lenvatinib…) pueden causar encefalopatía posterior reversible, que se manifiesta con tensión alta, dolor de cabeza, alteraciones visuales y confusión.",
    sources: [SOURCES.pres, SOURCES.ctcae],
    isNew: true,
  },
  {
    code: "escalado.ambar",
    level: "rojo",
    title: "Dos o más motivos en ámbar a la vez",
    detail: "Regla de UKONS. No cuenta la persistencia de síntomas leves, que es una regla propia de Kairo.",
    sources: [SOURCES.ukons],
    isNew: true,
  },
  {
    code: "inmunoterapia",
    level: "rojo",
    title: "Diarrea o cansancio de grado 2 o más con inmunoterapia",
    detail:
      "Muchos esquemas del cáncer renal combinan un fármaco oral con inmunoterapia. En esos pacientes, UKONS escala la diarrea y el cansancio a rojo por el riesgo de toxicidad inmunomediada. La diarrea de grado 1 pasa a ámbar.",
    sources: [SOURCES.ukons],
    isNew: true,
  },
  {
    code: "grado2",
    level: "ambar",
    title: "Cualquier síntoma de grado 2",
    detail: "Si el síntoma ha empeorado desde el último registro, el motivo indica el grado anterior.",
    sources: [SOURCES.ukons, SOURCES.basch],
  },
  {
    code: "hta",
    level: "ambar",
    title: "Tensión de 160/100 mmHg o más, sin síntomas",
    detail: "Corresponde al grado 3 de hipertensión de CTCAE v5.",
    sources: [SOURCES.ctcae],
  },
  {
    code: "adherencia",
    level: "ambar",
    title: "Ha dejado o se ha saltado tomas",
    detail:
      "La adherencia a los tratamientos orales varía entre el 46 % y el 100 % según los estudios. Saber que el paciente ha dejado la pastilla permite entender por qué y actuar antes de la consulta.",
    sources: [SOURCES.greer],
    isNew: true,
  },
  {
    code: "persistencia",
    level: "ambar",
    title: "El mismo síntoma 3 días seguidos, aunque sea leve",
    detail: "Regla propia de Kairo, heredada de OncoRen: un síntoma leve que no se va también merece atención.",
    sources: [],
  },
  {
    code: "silencio",
    level: "verde",
    title: "Sin registrar",
    detail: "Un paciente estable que lleva varios días sin contar cómo está aparece en gris en el panel.",
    sources: [],
  },
  {
    code: "relato.sin_interpretar",
    level: "ambar",
    title: "Relato que Kairo no ha podido interpretar",
    detail:
      "Si lo que cuenta el paciente es vago («me duele», «me encuentro regular», «tengo la tensión alta» sin cifras) o habla de algo que Kairo no sabe graduar, primero le pide que lo cuente con más detalle. Si sigue sin entenderlo, lo envía a enfermería para que lea el texto original. Nunca se marca en verde por no entenderlo. No cuenta para el escalado de dos ámbar.",
    sources: [SOURCES.ukons],
    isNew: true,
  },
];
