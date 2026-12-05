// Extractor de síntomas SIN IA, basado en palabras clave.
// Es la red de seguridad si no hay API key o no hay conexión: la demo nunca se queda en blanco.
// La versión con IA (Claude) gradúa con mucha más precisión y cita la frase del paciente.

import { SYMPTOMS, SYMPTOM_IDS } from "./symptoms";
import type { Grade, Measurements, SymptomEntry } from "./types";

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const INTENSIFIERS = ["mucho", "mucha", "muchos", "muchas", "muchisimo", "muy", "fatal", "no puedo", "fuerte", "bastante", "cada vez peor"];
const SEVERE = ["no puedo levantarme", "no puedo comer", "insoportable", "no me tengo en pie"];

const NUMBER_WORDS: Record<string, string> = {
  una: "1", uno: "1", un: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5",
  seis: "6", siete: "7", ocho: "8", nueve: "9", diez: "10", once: "11", doce: "12",
};

/** "cuatro o cinco veces" → "4 o 5 veces": los pacientes dicen los números con letra. */
const wordsToDigits = (t: string) =>
  t.replace(/\b(una|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g, (w) => NUMBER_WORDS[w]);

/** La tensión se dice en centímetros de mercurio: "16 de alta" o "16/10" son 160/100 mmHg. */
const toMmHg = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Math.round(n < 30 ? n * 10 : n);
};

/** Más de lo habitual en un rango ("4 o 5 veces", "4-5 veces"): se toma el número más alto, que es lo más seguro. */
function countBefore(t: string, words: string): number | undefined {
  const m = t.match(new RegExp(`(\\d+)(?:\\s*(?:o|u|a|-|y)\\s*(\\d+))?\\s*(?:${words})`));
  if (!m) return undefined;
  return Math.max(Number(m[1]), Number(m[2] ?? 0));
}

export function extractLocal(text: string): { symptoms: SymptomEntry[]; measurements: Measurements } {
  const t = wordsToDigits(normalize(text));
  const symptoms: SymptomEntry[] = [];

  for (const id of SYMPTOM_IDS) {
    const hit = SYMPTOMS[id].patientWords.map(normalize).find((w) => t.includes(w));
    if (!hit) continue;
    let grade: Grade = 1;
    if (INTENSIFIERS.some((w) => t.includes(w))) grade = 2;
    if (SEVERE.some((w) => t.includes(w))) grade = 3;
    if (id === "diarrea") {
      const n = countBefore(t, "veces|deposiciones");
      if (n !== undefined) grade = n >= 7 ? 3 : n >= 4 ? 2 : 1;
      if (/no salgo del bano|no paro de ir al bano/.test(t)) grade = 3;
    }
    if (id === "nauseas" && grade < 2 && /(como|comiendo|comer|he comido) (mucho |bastante )?menos/.test(t)) grade = 2;
    symptoms.push({ id, grade, evidence: hit });
  }

  const measurements: Measurements = {};
  const temp = t.match(/\b(3[5-9]|4[0-2])(?:[.,](\d))?\s*(?:grados|º|°)?/);
  if (temp && /fiebre|temperatura|grados|termometro/.test(t)) {
    measurements.temperature = Number(`${temp[1]}.${temp[2] ?? 0}`);
  }
  const bp =
    t.match(/(\d{2,3}(?:[.,]\d)?)\s*de alta\D{0,25}?(\d{1,3}(?:[.,]\d)?)\s*de baja/) ??
    (/tension|presion/.test(t) ? t.match(/(\d{2,3}(?:[.,]\d)?)\s*[/-]\s*(\d{1,3}(?:[.,]\d)?)/) : null);
  if (bp) {
    measurements.systolic = toMmHg(bp[1]);
    measurements.diastolic = toMmHg(bp[2]);
  }
  const MISSED = ["no me he tomado", "no me la he tomado", "no me las he tomado", "he dejado la pastilla", "he dejado el tratamiento", "he dejado de tomar", "me he saltado", "me salte", "se me olvido tomar", "se me ha olvidado tomar", "no la he tomado", "no las he tomado"];
  const MISSED_RE =
    /\b(se me (ha )?olvid(o|ado)|me olvide|olvide|me he saltado|me salte|no me (la |las )?(he )?toma(do|e))\b\W+(\w+\W+){0,3}?(la |las |el |mi )?(pastilla|pastillas|capsula|capsulas|comprimido|toma|tomas|dosis|tratamiento|medicacion|medicina)\b/;
  if (MISSED.some((w) => t.includes(w)) || MISSED_RE.test(t)) measurements.missedDose = true;
  const FEVER = ["fiebre", "febricula", "escalofrios", "tiritona", "tiritando", "destemplad"];
  const NEGATED = /\b(no tengo|no he tenido|sin|ni)\s+(fiebre|febricula|escalofrios)/;
  if (FEVER.some((w) => t.includes(w)) && !NEGATED.test(t)) measurements.feverReported = true;
  return { symptoms, measurements };
}
