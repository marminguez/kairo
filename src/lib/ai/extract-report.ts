import "server-only";
import { extractLocal } from "../domain/extract-local";
import { raiseWithLocal } from "../domain/merge-grades";
import { extractWithAI } from "./extract";

export type ExtractResult = ReturnType<typeof extractLocal> & { engine: "ia" | "local" };

/**
 * Convierte el relato del paciente en síntomas graduados, en el servidor.
 * Usa la IA si hay ANTHROPIC_API_KEY; si no hay clave o la IA falla, usa el extractor local.
 */
export async function extractReport(text: string, drugId?: string): Promise<ExtractResult> {
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const ai = await extractWithAI(text, drugId);
      // Red de seguridad: las reglas locales pueden subir un grado que la IA haya dado más bajo.
      return { ...ai, symptoms: raiseWithLocal(ai.symptoms, extractLocal(text).symptoms), engine: "ia" };
    } catch (e) {
      console.error("[extract] La IA ha fallado, se usa el extractor local:", e instanceof Error ? e.message : e);
    }
  }
  return { ...extractLocal(text), engine: "local" };
}
