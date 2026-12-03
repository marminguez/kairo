// Prueba: ¿puede MedGemma, un modelo médico abierto que corre en local, sustituir a la IA en la nube
// en la extracción de síntomas de Kairo sin que cambie el semáforo?
//
// Usa exactamente las mismas instrucciones que la app (src/lib/ai/extract-prompt.ts) y compara tres motores:
//   - MedGemma en local (servidor compatible con OpenAI: llama.cpp, LM Studio u Ollama)
//   - Claude (solo si hay ANTHROPIC_API_KEY en .env.local)
//   - El extractor local de palabras clave (referencia mínima)
//
// Lo importante es el nivel del semáforo, que lo calculan siempre las mismas reglas (triage.ts).
// Un "infratriaje" (el modelo da un nivel más bajo que el esperado) es el error grave.
//
// Arrancar MedGemma (una vez, descarga ~3 GB):
//   brew install llama.cpp
//   llama-server -hf unsloth/medgemma-1.5-4b-it-GGUF:UD-Q4_K_XL --jinja --port 8080
// Ejecutar la prueba:
//   npm run test:medgemma
//
// Variables opcionales: MEDGEMMA_URL (por defecto http://localhost:8080/v1), MEDGEMMA_MODEL.
// Con Ollama: MEDGEMMA_URL=http://localhost:11434/v1 MEDGEMMA_MODEL=hf.co/mradermacher/medgemma-1.5-4b-it-i1-GGUF:Q4_K_M

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { Output, SYSTEM, toResult, userMessage } from "../src/lib/ai/extract-prompt";
import { SYMPTOMS } from "../src/lib/domain/symptoms";
import { DRUGS } from "../src/lib/domain/drugs";
import { extractLocal } from "../src/lib/domain/extract-local";
import { triage, type TriageContext } from "../src/lib/domain/triage";
import type { Measurements, SymptomEntry, TriageLevel } from "../src/lib/domain/types";

const MEDGEMMA_URL = (process.env.MEDGEMMA_URL || "http://localhost:8080/v1").replace(/\/$/, "");
const MEDGEMMA_MODEL = process.env.MEDGEMMA_MODEL || "medgemma";
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

type Result = { symptoms: SymptomEntry[]; measurements: Measurements };

interface Case {
  name: string;
  text: string;
  drugId: string;
  context?: TriageContext;
  /** Lo que debería extraer un buen modelo (revisar con Jose). */
  expected: Result;
}

const CASES: Case[] = [
  {
    name: "Frase de la demo",
    text: "Desde ayer tengo diarrea, unas cinco veces al día, me arden mucho las plantas de los pies y tengo 38,4 de fiebre",
    drugId: "sunitinib",
    expected: {
      symptoms: [
        { id: "diarrea", grade: 2 },
        { id: "mano_pie", grade: 2 },
      ],
      measurements: { temperature: 38.4, feverReported: true },
    },
  },
  {
    name: "Se encuentra bien",
    text: "Hoy me encuentro bien, sin fiebre ni nada raro",
    drugId: "sunitinib",
    expected: { symptoms: [], measurements: {} },
  },
  {
    name: "Lenguaje coloquial",
    text: "No salgo del baño desde anoche y estoy que no me tengo en pie",
    drugId: "sunitinib",
    expected: {
      symptoms: [
        { id: "diarrea", grade: 3 },
        { id: "fatiga", grade: 3 },
      ],
      measurements: {},
    },
  },
  {
    name: "Tensión en formato español",
    text: "Me he tomado la tensión y tengo 16 de alta y 10 de baja, y me duele bastante la cabeza",
    drugId: "sunitinib",
    expected: {
      symptoms: [{ id: "cefalea", grade: 2 }],
      measurements: { systolic: 160, diastolic: 100 },
    },
  },
  {
    name: "Piel amarilla del sunitinib (no es ictericia)",
    text: "Tengo las manos un poco amarillas, por lo demás estoy bien",
    drugId: "sunitinib",
    expected: { symptoms: [], measurements: {} },
  },
  {
    name: "Fiebre sin termómetro",
    text: "Tengo escalofríos y creo que algo de fiebre, pero no tengo termómetro",
    drugId: "sunitinib",
    expected: { symptoms: [], measurements: { feverReported: true } },
  },
  {
    name: "Toma olvidada y náuseas",
    text: "Ayer se me olvidó la pastilla y tengo náuseas, estoy comiendo menos que antes",
    drugId: "sunitinib",
    expected: { symptoms: [{ id: "nauseas", grade: 2 }], measurements: { missedDose: true } },
  },
  {
    name: "Dolor en el pecho",
    text: "Noto como una presión en el pecho cuando subo las escaleras",
    drugId: "sunitinib",
    expected: { symptoms: [{ id: "dolor_toracico", grade: 2 }], measurements: {} },
  },
  {
    name: "Diarrea con inmunoterapia",
    text: "Tengo diarrea, unas cuatro o cinco veces al día",
    drugId: "nivolumab",
    context: { immunotherapy: true },
    expected: { symptoms: [{ id: "diarrea", grade: 2 }], measurements: {} },
  },
];

async function medgemma(c: Case): Promise<Result> {
  const drug = DRUGS[c.drugId];
  const res = await fetch(`${MEDGEMMA_URL}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MEDGEMMA_MODEL,
      temperature: 0,
      max_tokens: 1024,
      // Gemma no tiene rol de sistema propio: las instrucciones van al principio del mensaje.
      messages: [{ role: "user", content: `${SYSTEM}\n\n${userMessage(c.text, drug?.name)}` }],
      // Salida forzada al mismo esquema JSON que usa la app.
      response_format: {
        type: "json_schema",
        json_schema: { name: "extraccion", strict: true, schema: z.toJSONSchema(Output) },
      },
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`MedGemma respondió ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const content: string = data.choices?.[0]?.message?.content ?? "";
  const json = content.replace(/^```(?:json)?\s*|\s*```$/g, "");
  return toResult(Output.parse(JSON.parse(json)));
}

async function claude(c: Case): Promise<Result> {
  const drug = DRUGS[c.drugId];
  const message = await new Anthropic().messages.parse({
    model: CLAUDE_MODEL,
    max_tokens: 1024,
    system: SYSTEM,
    messages: [{ role: "user", content: userMessage(c.text, drug?.name) }],
    output_config: { format: zodOutputFormat(Output) },
  });
  if (!message.parsed_output) throw new Error("Claude no ha devuelto una respuesta válida");
  return toResult(message.parsed_output);
}

const RANK: Record<TriageLevel, number> = { verde: 0, ambar: 1, rojo: 2 };
const levelOf = (r: Result, c: Case) => triage(r.symptoms, r.measurements, [], undefined, new Date(), c.context ?? {}).level;
const fmt = (r: Result) =>
  [
    ...r.symptoms.map((s) => `${s.id} g${s.grade}`),
    ...Object.entries(r.measurements).map(([k, v]) => `${k}=${v}`),
  ].join(", ") || "nada";

interface Score {
  level: number;
  under: number;
  symptoms: number;
  grades: number;
  measures: number;
  errors: number;
  ms: number;
}

function compare(got: Result, c: Case) {
  const exp = c.expected;
  const ids = (r: Result) => r.symptoms.map((s) => s.id).sort().join(",");
  const sameIds = ids(got) === ids(exp);
  const sameGrades = sameIds && // En los síntomas de alarma basta con detectarlos: cualquier grado es rojo.
    exp.symptoms.every((e) => SYMPTOMS[e.id].redFlag || got.symptoms.find((g) => g.id === e.id)?.grade === e.grade);
  const m = (r: Result) =>
    JSON.stringify([r.measurements.temperature ?? null, r.measurements.systolic ?? null, r.measurements.diastolic ?? null, !!r.measurements.feverReported, !!r.measurements.missedDose]);
  return { sameIds, sameGrades, sameMeasures: m(got) === m(exp), level: levelOf(got, c) };
}

async function run(name: string, engine: (c: Case) => Promise<Result>) {
  const score: Score = { level: 0, under: 0, symptoms: 0, grades: 0, measures: 0, errors: 0, ms: 0 };
  console.log(`\n=== ${name} ===`);
  for (const c of CASES) {
    const expectedLevel = levelOf(c.expected, c);
    const t0 = Date.now();
    try {
      const got = await engine(c);
      const ms = Date.now() - t0;
      score.ms += ms;
      const r = compare(got, c);
      const ok = r.level === expectedLevel;
      const under = RANK[r.level] < RANK[expectedLevel];
      score.level += ok ? 1 : 0;
      score.under += under ? 1 : 0;
      score.symptoms += r.sameIds ? 1 : 0;
      score.grades += r.sameGrades ? 1 : 0;
      score.measures += r.sameMeasures ? 1 : 0;
      const mark = ok ? "✓" : under ? "✗ INFRATRIAJE" : "△ sobretriaje";
      console.log(`${mark}  ${c.name}  ·  ${r.level} (esperado ${expectedLevel})  ·  ${(ms / 1000).toFixed(1)} s`);
      if (!r.sameGrades || !r.sameMeasures) console.log(`     obtenido: ${fmt(got)}\n     esperado: ${fmt(c.expected)}`);
    } catch (e) {
      score.errors += 1;
      console.log(`!  ${c.name}  ·  error: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  const n = CASES.length;
  console.log(
    `--- Semáforo correcto ${score.level}/${n} · infratriajes ${score.under} · síntomas ${score.symptoms}/${n} · grados ${score.grades}/${n} · mediciones ${score.measures}/${n} · errores ${score.errors} · media ${(score.ms / Math.max(1, n - score.errors) / 1000).toFixed(1)} s`,
  );
}

async function main() {
  const reachable = await fetch(`${MEDGEMMA_URL}/models`, { signal: AbortSignal.timeout(3000) })
    .then((r) => r.ok)
    .catch(() => false);
  if (reachable) await run(`MedGemma en local (${MEDGEMMA_URL})`, medgemma);
  else console.log(`\nMedGemma no responde en ${MEDGEMMA_URL}. Arráncalo con:\n  llama-server -hf unsloth/medgemma-1.5-4b-it-GGUF:UD-Q4_K_XL --jinja --port 8080`);

  if (process.env.ANTHROPIC_API_KEY) await run(`Claude (${CLAUDE_MODEL})`, claude);
  else console.log("\nSin ANTHROPIC_API_KEY: se omite la comparación con Claude.");

  await run("Extractor local (palabras clave)", async (c) => extractLocal(c.text));
}

main();
