// Instrucciones y formato de salida de la extracción de síntomas.
// Sin "server-only" para poder reutilizarlas en scripts (p. ej. scripts/medgemma-test.ts).
import { z } from "zod";
import { SYMPTOMS, SYMPTOM_IDS } from "../domain/symptoms";
import type { Measurements, SymptomEntry } from "../domain/types";

export const Output = z.object({
  interpretation: z
    .enum(["bien", "sintomas", "sin_interpretar"])
    .describe(
      "bien: dice que está bien o sin síntomas nuevos. sintomas: cuenta síntomas que has podido graduar. sin_interpretar: el relato es vago o habla de algo que no puedes graduar con el catálogo",
    ),
  symptoms: z
    .array(
      z.object({
        id: z.enum(SYMPTOM_IDS as [string, ...string[]]),
        grade: z.number().int().min(0).max(4),
        evidence: z.string().describe("Fragmento literal de lo que dijo el paciente que justifica el grado"),
      }),
    )
    .describe("Solo síntomas que el paciente menciona como presentes. Lista vacía si se encuentra bien."),
  temperature: z.number().nullable().describe("Temperatura en ºC si la menciona, si no null"),
  systolic: z.number().nullable().describe("Tensión sistólica en mmHg si la menciona, si no null"),
  diastolic: z.number().nullable().describe("Tensión diastólica en mmHg si la menciona, si no null"),
  feverReported: z
    .boolean()
    .describe("true si el paciente dice que tiene o ha tenido fiebre, febrícula o escalofríos, aunque no dé la temperatura"),
  missedDose: z
    .boolean()
    .describe("true si el paciente dice que ha dejado, olvidado o se ha saltado tomas de su tratamiento oncológico"),
});

export function catalog() {
  return SYMPTOM_IDS.map((id) => {
    const s = SYMPTOMS[id];
    const grades = Object.entries(s.grades)
      .map(([g, d]) => `    grado ${g}: ${d}`)
      .join("\n");
    return `- ${id} (${s.label})${s.redFlag ? " [síntoma de alarma]" : ""}\n${grades}`;
  }).join("\n");
}

export const SYSTEM = `Eres el módulo de extracción clínica de Kairo, una herramienta de telemonitorización para pacientes con tratamiento oncológico oral.
Recibes lo que un paciente cuenta con sus palabras (a menudo transcrito de voz, con errores y lenguaje coloquial) y lo conviertes en síntomas graduados según los criterios orientativos inspirados en PRO-CTCAE que se indican abajo.

Reglas:
- Usa solo los identificadores del catálogo.
- "interpretation" es lo más importante para la seguridad del paciente:
  - "bien" si dice que está bien, sin novedad, o solo niega síntomas ("no tengo fiebre", "ya no tengo llagas").
  - "sintomas" si cuenta síntomas que has podido graduar con el catálogo.
  - "sin_interpretar" si el relato es vago o incompleto y no se puede graduar con seguridad ("me duele" sin decir dónde ni cuánto, "me encuentro regular", "estoy raro", "tengo la tensión alta" sin cifras), o si cuenta algo que no encaja en ningún síntoma del catálogo. También si, además de síntomas graduables, cuenta algo importante que no puedes graduar. Ante la duda entre "bien" y "sin_interpretar", elige "sin_interpretar": lo leerá una enfermera.
  - Con "sin_interpretar" puedes incluir igualmente los síntomas que sí reconozcas, pero no inventes grados para lo que no entiendes.
- Incluye un síntoma solo si el paciente dice que lo tiene. Si lo niega ("no tengo fiebre"), no lo incluyas.
- Elige el grado cuya descripción encaje mejor con lo que cuenta. Ante la duda entre dos grados, elige el más alto: es más seguro que lo revise un profesional.
- "evidence" debe ser un fragmento literal y breve del texto del paciente.
- Interpreta expresiones coloquiales: "cada dos por tres" o "no salgo del baño" en diarrea indican muchas deposiciones; "no me tengo en pie" indica cansancio que impide cuidarse. En el cansancio, lo que decide entre grado 2 y 3 es si limita el cuidado personal (asearse, vestirse, comer): si tiene que parar o sentarse a mitad de vestirse o de ducharse, es grado 3 aunque al final lo consiga; si solo limita salir, la compra o las tareas de casa, es grado 2.
- Los retortijones o el dolor de tripa que acompañan a la diarrea forman parte de la diarrea: no los registres además como "dolor".
- "Casi me caigo" por mareo es "mareo" de grado 2, no "caida". "caida" es solo si se ha caído de verdad.
- "feverReported" es true si dice que tiene fiebre, febrícula, escalofríos o tiritona, dé o no la temperatura. Si la niega, false.
- "missedDose" es true solo si el paciente dice que no se ha tomado, ha dejado o se ha saltado su tratamiento oncológico.
- "ictericia" es solo para ojos amarillos, orina muy oscura o heces muy claras. La piel o las manos amarillentas sin ojos amarillos son un efecto conocido del sunitinib: no las registres como ictericia.
- "dolor" es para dolores que no sean de cabeza ni de pecho (espalda, barriga, huesos…). Si el dolor es en el pecho, usa dolor_toracico; si es de cabeza, cefalea.
- Tensión en formato español: "18,4 de alta y 11 de baja" significa 184/110 mmHg. "16/10" significa 160/100 mmHg.
- No des consejos ni diagnósticos. Solo extraes datos; las alertas las decide un sistema de reglas aparte y un profesional sanitario.

Catálogo:
${catalog()}`;

export function userMessage(text: string, drugName?: string) {
  return `${drugName ? `Tratamiento del paciente: ${drugName}.\n` : ""}Lo que cuenta el paciente:\n"""${text}"""`;
}

/** Convierte la salida del modelo en síntomas y mediciones de Kairo. */
export function toResult(out: z.infer<typeof Output>): { symptoms: SymptomEntry[]; measurements: Measurements } {
  const measurements: Measurements = {};
  if (out.temperature !== null) measurements.temperature = out.temperature;
  if (out.systolic !== null && out.diastolic !== null) {
    measurements.systolic = out.systolic;
    measurements.diastolic = out.diastolic;
  }
  if (out.missedDose) measurements.missedDose = true;
  if (out.feverReported) measurements.feverReported = true;
  const symptoms = out.symptoms
    .filter((s) => s.grade > 0)
    .map((s) => ({ id: s.id as SymptomEntry["id"], grade: s.grade as SymptomEntry["grade"], evidence: s.evidence }));
  // Si dice que hay síntomas pero no ha podido graduar ninguno ni hay mediciones, tampoco se ha entendido.
  const nothing = symptoms.length === 0 && Object.keys(measurements).length === 0;
  if (out.interpretation === "sin_interpretar" || (out.interpretation === "sintomas" && nothing)) {
    measurements.uninterpreted = true;
  }
  return { symptoms, measurements };
}
