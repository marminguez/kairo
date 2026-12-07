// Extractor de síntomas SIN IA, basado en palabras clave.
// Es la red de seguridad si no hay API key o no hay conexión: la demo nunca se queda en blanco.
// La versión con IA (Claude) gradúa con mucha más precisión y cita la frase del paciente.
// Regla de seguridad: si no reconoce nada y el paciente no dice que está bien, marca el relato
// como sin interpretar para que lo lea enfermería. Nunca verde por no entenderlo.

import { SYMPTOMS, SYMPTOM_IDS } from "./symptoms";
import type { Grade, Measurements, SymptomEntry, SymptomId } from "./types";

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const INTENSIFIERS = ["mucho", "mucha", "muchos", "muchas", "muchisimo", "muy", "fatal", "no puedo", "fuerte", "bastante", "cada vez peor"];
const SEVERE = ["no puedo levantarme", "no puedo comer", "insoportable", "no me tengo en pie"];

// ── Números dichos con palabras ("treinta y ocho coma dos", "ciento sesenta y cinco") ──
const UNITS: Record<string, number> = {
  cero: 0, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18,
  diecinueve: 19, veinte: 20, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
};
const TENS: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const HUNDREDS: Record<string, number> = { cien: 100, ciento: 100, doscientos: 200, doscientas: 200 };
const alt = (o: Record<string, number>) => Object.keys(o).join("|");
// Centenas, decenas "y" unidades, o un número suelto. "dos y tres" NO se suma: son dos números.
const TENS_PART = `(?:${alt(TENS)})(?:\\s+y\\s+(?:${alt(UNITS)}))?`;
const NUMBER_WORD = new RegExp(
  `\\b(?:(?:${alt(HUNDREDS)})(?:\\s+(?:${TENS_PART}|${alt(UNITS)}))?|${TENS_PART}|${alt(UNITS)})\\b`,
  "g",
);

function wordsToNumber(phrase: string): number {
  let total = 0;
  for (const w of phrase.split(/\s+/)) {
    if (w === "y") continue;
    total += HUNDREDS[w] ?? TENS[w] ?? UNITS[w] ?? 0;
  }
  return total;
}

/** "treinta y ocho coma dos" → "38,2"; "cuatro o cinco veces" → "4 o 5 veces"; "38 y medio" → "38,5". */
function spokenNumbers(t: string): string {
  return t
    .replace(NUMBER_WORD, (m) => String(wordsToNumber(m)))
    .replace(/(\d+)\s+coma\s+(\d)/g, "$1,$2")
    .replace(/\b(3[5-9]|4[0-2])\s+y\s+medio\b/g, "$1,5");
}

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

// ── Negaciones: "no tengo fiebre ni diarrea", "no me duele el pecho", "ya no tengo llagas", "sin vómitos" ──
const NEGATOR = /\b(no|ni|sin|tampoco|nada de|ya no)\b/g;
/** "no" que no niega el síntoma que viene detrás: "no paro de ir al baño", "no puedo comer", "no me tengo en pie"… */
const NOT_A_NEGATION = /^no (paro|puedo|me tengo|salgo|se me pasa|se me va|se va|me baja|me apetece|duermo|veo|se donde|consigo|aguanto|me deja)/;

/** El síntoma que empieza en `index` está negado dentro de su frase. */
function negatedAt(t: string, index: number): boolean {
  const clauseStart = Math.max(
    0,
    ...[".", ",", ";", ":", "!", "?", " pero ", " aunque ", " es mas bien "].map((c) => {
      const i = t.lastIndexOf(c, index - 1);
      return i < 0 ? 0 : i + c.length;
    }),
  );
  const before = t.slice(clauseStart, index);
  const words = before.trim().split(/\s+/).filter(Boolean);
  const window = words.slice(-5).join(" ");
  let negated = false;
  for (const m of window.matchAll(NEGATOR)) {
    const rest = window.slice(m.index);
    // La excepción mira también lo que viene detrás: en "no salgo del baño" el síntoma es "salgo del baño".
    if (NOT_A_NEGATION.test(`${rest} ${t.slice(index, index + 40)}`.replace(/\s+/g, " "))) continue;
    // "no puedo ni comer y tengo diarrea": una "y" después del negador abre otra idea.
    if (/\b(y|que)\b/.test(rest.slice(m[0].length))) continue;
    negated = true;
  }
  return negated;
}

/** Primera mención no negada de alguna palabra; cuenta también si alguna aparece negada. */
function findHit(t: string, words: string[]): { hit?: string; negated: boolean } {
  let negated = false;
  for (const w of words.map(normalize)) {
    let from = 0;
    for (;;) {
      const i = t.indexOf(w, from);
      if (i < 0) break;
      if (negatedAt(t, i)) negated = true;
      else return { hit: w, negated };
      from = i + w.length;
    }
  }
  return { negated };
}

const WELL = /\b(bien|genial|estupend[oa]|perfect[oa]|sin novedad|nada nuevo|todo normal|como siempre|mejor)\b/;
const NOT_WELL = /\bno (me encuentro|estoy|me siento|me noto) (nada |muy |del todo )?bien\b|\bregular\b|\bmal\b|\bfatal\b|\brar[oa]\b|\bpeor\b/;

/** Ajustes de grado por lo que cuenta de su vida diaria (CTCAE/UKONS: limita tareas de casa = 2; limita cuidarse = 3). */
function adjustGrade(id: SymptomId, t: string, grade: Grade): Grade {
  const at = (g: Grade) => (g > grade ? g : grade);
  switch (id) {
    case "diarrea": {
      const n = countBefore(t, "veces|deposiciones");
      if (n !== undefined) return n >= 7 ? 3 : n >= 4 ? 2 : 1;
      if (/no salgo del bano|no paro de ir al (bano|vater|water)/.test(t)) return 3;
      return grade;
    }
    case "vomitos": {
      // UKONS: 1–2 episodios en 24 h grado 1; 3–5 grado 2; 6–10 grado 3; más de 10 grado 4.
      const n = countBefore(t, "veces|vomitos");
      if (n !== undefined) return n > 10 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : 1;
      return grade;
    }
    case "nauseas":
      return /(como|comiendo|comer|he comido) (mucho |bastante )?menos/.test(t) ? at(2) : grade;
    case "fatiga":
      // Grado 3 (CTCAE v5): limita el autocuidado, como asearse o vestirse.
      if (/ni duchar|no puedo duchar|(me paso|todo) el dia en (el sofa|la cama)|no me puedo levantar|mitad de vestirme|no puedo vestirme|vestirme sol[oa]|ayudar(me)? a (vestirme|ducharme|asearme)|no puedo (asearme|lavarme)/.test(t)) return at(3);
      if (/no puedo (ir a )?trabajar|ni descansando|no se me pasa/.test(t)) return at(2);
      return grade;
    case "mucositis":
      return /(me cuesta|no puedo) (tragar|beber|comer)/.test(t) ? at(3) : grade;
    case "mano_pie":
      return /(me duele|duelen?) al andar|no puedo andar|casi no salgo|no puedo (abrir|coger|cerrar)/.test(t) ? at(2) : grade;
    case "mareo":
      if (/no me puedo levantar|no puedo levantarme|en la cama/.test(t)) return at(3);
      return /casi me caigo|me tengo que agarrar|tengo que agarrarme|me agarro/.test(t) ? at(2) : grade;
    case "caida":
      return /cabeza|sangr|no me puedo levantar|no podia levantarme/.test(t) ? 3 : 2;
    case "estrenimiento": {
      const n = countBefore(t, "dias");
      const byDays: Grade | undefined = n === undefined ? undefined : n >= 4 ? 4 : n >= 3 ? 3 : n >= 2 ? 2 : 1;
      const swollen = /tripa (hinchada|dura)|barriga (hinchada|dura)|me duele la tripa/.test(t) ? 3 : 1;
      return Math.max(byDays ?? grade, swollen) as Grade;
    }
    case "piel": {
      if (/todo el cuerpo|ampollas|me sangra|heridas/.test(t)) return 3;
      const zones = ["brazos", "piernas", "pecho", "espalda", "tripa", "barriga", "cara", "cuello", "manos"].filter((z) => t.includes(z));
      return zones.length >= 2 ? at(2) : grade;
    }
    default:
      return grade;
  }
}

export function extractLocal(text: string): { symptoms: SymptomEntry[]; measurements: Measurements } {
  const t = spokenNumbers(normalize(text));
  const symptoms: SymptomEntry[] = [];
  let anyNegated = false;

  for (const id of SYMPTOM_IDS) {
    let words = SYMPTOMS[id].patientWords;
    // "mareo de estómago" son náuseas; "casi me caigo" es mareo, no una caída.
    if (id === "mareo" && !/mareo(?! de estomago)|maread|vertigo|vueltas|gira|inestable/.test(t)) continue;
    if (id === "caida" && /casi me caigo/.test(t) && !/me he caido|me cai\b|me he ido al suelo/.test(t)) continue;
    if (id === "mano_pie") words = words.filter((w) => w !== "pies" || !/\bde pie\b/.test(t));
    let { hit, negated } = findHit(t, words);
    // Dolor en el pecho dicho de mil formas ("dolor fuerte en el pecho", "me aprieta aquí en el pecho"):
    // cualquier palabra de dolor u opresión cerca de "pecho", en la misma frase. "Me pica en el pecho" no cuenta.
    if (id === "dolor_toracico" && !hit) {
      const m = t.match(/\b(dolor|duele|duelen|opresion|presion|aprieta|pinchazo|punzada|quema|ardor)\b[^.;]{0,25}\bpecho\b|\bpecho\b[^.;]{0,15}\b(dolor|duele|duelen|aprieta|oprime|quema)\b/);
      if (m && m.index !== undefined) {
        if (negatedAt(t, m.index)) negated = true;
        else hit = m[0];
      }
    }
    anyNegated ||= negated;
    if (!hit) continue;
    let grade: Grade = 1;
    if (INTENSIFIERS.some((w) => t.includes(w))) grade = 2;
    if (SEVERE.some((w) => t.includes(w))) grade = 3;
    symptoms.push({ id, grade: adjustGrade(id, t, grade), evidence: hit });
  }

  const measurements: Measurements = {};
  // Temperatura: con decimales ("37,8") no hace falta la palabra fiebre; un número entero sí necesita contexto.
  const temp = t.match(/\b(3[5-9]|4[0-2])(?:[.,](\d))?\s*(grados|º|°)?/);
  if (temp && (temp[2] !== undefined || temp[3] || /fiebre|temperatura|termometro|marca/.test(t))) {
    measurements.temperature = Number(`${temp[1]}.${temp[2] ?? 0}`);
  }
  const bp =
    t.match(/(\d{2,3}(?:[.,]\d)?)\s*de alta\D{0,25}?(\d{1,3}(?:[.,]\d)?)\s*de baja/) ??
    (/tension|presion/.test(t) ? t.match(/(\d{2,3}(?:[.,]\d)?)\s*(?:[/-]|con)\s*(\d{1,3}(?:[.,]\d)?)/) : null);
  if (bp) {
    measurements.systolic = toMmHg(bp[1]);
    measurements.diastolic = toMmHg(bp[2]);
  }
  const MISSED = ["me la he saltado", "he dejado la pastilla", "he dejado el tratamiento", "he dejado de tomar", "se me olvido tomar", "se me ha olvidado tomar", "no me la he tomado", "no me las he tomado"];
  const MISSED_RE =
    /\b(se me (ha |a )?olvid(o|ado)|me olvide|olvide|me he saltado|me salte|no me (la |las )?(he )?toma(do|e))\b\W+(\w+\W+){0,3}?(la |las |el |mi )?(pastilla|pastillas|capsula|capsulas|comprimido|toma|tomas|dosis|tratamiento|medicacion|medicina)\b/;
  if (MISSED.some((w) => t.includes(w)) || MISSED_RE.test(t)) measurements.missedDose = true;
  const fever = findHit(t, ["fiebre", "febricula", "escalofrios", "tiritona", "tiritando", "destemplad"]);
  anyNegated ||= fever.negated;
  if (fever.hit) measurements.feverReported = true;

  // Nada reconocido y no dice que esté bien (ni solo niega síntomas): lo lee enfermería.
  const found = symptoms.length > 0 || Object.keys(measurements).length > 0;
  const well = WELL.test(t.replace(/nada raro/g, "")) && !NOT_WELL.test(t.replace(/nada raro/g, ""));
  if (!found && !well && !anyNegated) measurements.uninterpreted = true;
  return { symptoms, measurements };
}
