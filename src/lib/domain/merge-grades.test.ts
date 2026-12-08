import { describe, expect, it } from "vitest";
import { raiseWithLocal } from "./merge-grades";
import { extractLocal } from "./extract-local";

describe("raiseWithLocal", () => {
  it("sube el grado si las reglas locales dan uno mayor (frase de la demo)", () => {
    const local = extractLocal("Ayer estaba cansado, pero pude salir a comprar. Hoy he tenido que sentarme a mitad de vestirme.").symptoms;
    const r = raiseWithLocal([{ id: "fatiga", grade: 2, evidence: "sentarme a mitad de vestirme" }], local);
    expect(r).toEqual([{ id: "fatiga", grade: 3, evidence: "sentarme a mitad de vestirme" }]);
  });

  it("no baja grados ni añade síntomas que la IA no ha visto", () => {
    const r = raiseWithLocal([{ id: "fatiga", grade: 3 }], [{ id: "fatiga", grade: 1 }, { id: "diarrea", grade: 2 }]);
    expect(r).toEqual([{ id: "fatiga", grade: 3 }]);
  });
});
