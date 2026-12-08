import type { SymptomEntry } from "./types";

/**
 * Red de seguridad sobre la extracción de la IA: si las reglas del extractor local
 * dan a un síntoma que la IA también ha encontrado un grado más alto, se queda el más alto.
 * Nunca añade síntomas que la IA no haya visto ni baja ningún grado.
 * Sigue la regla de Kairo: ante la duda entre dos grados, el más alto.
 */
export function raiseWithLocal(ai: SymptomEntry[], local: SymptomEntry[]): SymptomEntry[] {
  return ai.map((s) => {
    const l = local.find((x) => x.id === s.id);
    return l && l.grade > s.grade ? { ...s, grade: l.grade, evidence: s.evidence ?? l.evidence } : s;
  });
}
