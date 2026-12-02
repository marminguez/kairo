import { describe, expect, it } from "vitest";
import { triage } from "./triage";

const NOW = new Date("2026-11-20T10:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe("triage", () => {
  it("verde sin síntomas", () => {
    expect(triage([], {}, [], undefined, NOW).level).toBe("verde");
  });

  it("verde con síntoma leve aislado", () => {
    expect(triage([{ id: "fatiga", grade: 1 }], {}, [], undefined, NOW).level).toBe("verde");
  });

  it("ámbar con grado 2", () => {
    const r = triage([{ id: "diarrea", grade: 2 }], {}, [], undefined, NOW);
    expect(r.level).toBe("ambar");
    expect(r.reasons[0].rule).toBe("grado2.diarrea");
  });

  it("rojo con grado 3", () => {
    expect(triage([{ id: "mano_pie", grade: 3 }], {}, [], undefined, NOW).level).toBe("rojo");
  });

  it("rojo con síntoma de alarma aunque sea leve", () => {
    expect(triage([{ id: "dolor_toracico", grade: 1 }], {}, [], undefined, NOW).level).toBe("rojo");
  });

  it("rojo con fiebre", () => {
    expect(triage([], { temperature: 38.2 }, [], undefined, NOW).level).toBe("rojo");
  });

  it("ámbar y rojo por tensión arterial", () => {
    expect(triage([], { systolic: 165, diastolic: 95 }, [], undefined, NOW).level).toBe("ambar");
    expect(triage([], { systolic: 185, diastolic: 100 }, [], undefined, NOW).level).toBe("rojo");
  });

  it("ámbar por persistencia de un síntoma leve 3 días", () => {
    const history = [
      { createdAt: daysAgo(1), symptoms: [{ id: "nauseas" as const, grade: 1 as const }] },
      { createdAt: daysAgo(2), symptoms: [{ id: "nauseas" as const, grade: 1 as const }] },
    ];
    const r = triage([{ id: "nauseas", grade: 1 }], {}, history, undefined, NOW);
    expect(r.level).toBe("ambar");
    expect(r.reasons[0].text).toContain("3 días");
  });

  it("no cuenta persistencia si hay un día sin síntoma", () => {
    const history = [
      { createdAt: daysAgo(1), symptoms: [{ id: "nauseas" as const, grade: 1 as const }] },
      { createdAt: daysAgo(3), symptoms: [{ id: "nauseas" as const, grade: 1 as const }] },
    ];
    expect(triage([{ id: "nauseas", grade: 1 }], {}, history, undefined, NOW).level).toBe("verde");
  });

  it("el nivel final es el máximo y las razones se ordenan de mayor a menor", () => {
    const r = triage(
      [
        { id: "diarrea", grade: 2 },
        { id: "vomitos", grade: 3 },
      ],
      {},
      [],
      undefined,
      NOW,
    );
    expect(r.level).toBe("rojo");
    expect(r.reasons.map((x) => x.level)).toEqual(["rojo", "ambar"]);
  });
});

describe("persistencia combinada", () => {
  it("no duplica el motivo si el síntoma ya es grado 2", () => {
    const h = [1, 2].map((d) => ({ createdAt: daysAgo(d), symptoms: [{ id: "diarrea" as const, grade: 2 as const }] }));
    const r = triage([{ id: "diarrea", grade: 2 }], {}, h, undefined, NOW);
    expect(r.reasons).toHaveLength(1);
    expect(r.reasons[0].text).toBe("Diarrea grado 2, 3 días seguidos");
  });
});

describe("reglas nuevas (UKONS, CTCAE, fichas técnicas)", () => {
  it("fiebre referida sin temperatura es rojo; con temperatura normal manda la medida", () => {
    const r = triage([], { feverReported: true }, [], undefined, NOW);
    expect(r.level).toBe("rojo");
    expect(r.reasons[0].rule).toBe("fiebre.referida");
    expect(triage([], { feverReported: true, temperature: 36.8 }, [], undefined, NOW).level).toBe("verde");
  });

  it("fiebre desde 37,5 ºC y temperatura baja por debajo de 36 ºC", () => {
    expect(triage([], { temperature: 37.5 }, [], undefined, NOW).level).toBe("rojo");
    expect(triage([], { temperature: 37.4 }, [], undefined, NOW).level).toBe("verde");
    const low = triage([], { temperature: 35.8 }, [], undefined, NOW);
    expect(low.level).toBe("rojo");
    expect(low.reasons[0].rule).toBe("hipotermia");
  });

  it("dos ámbar a la vez se escalan a rojo", () => {
    const r = triage([{ id: "diarrea", grade: 2 }, { id: "mano_pie", grade: 2 }], {}, [], undefined, NOW);
    expect(r.level).toBe("rojo");
    expect(r.reasons[0].rule).toBe("escalado.ambar");
    expect(r.reasons.filter((x) => x.level === "ambar")).toHaveLength(2);
  });

  it("la persistencia de un síntoma leve no cuenta para el escalado", () => {
    const h = [1, 2].map((d) => ({ createdAt: daysAgo(d), symptoms: [{ id: "nauseas" as const, grade: 1 as const }] }));
    const r = triage([{ id: "nauseas", grade: 1 }, { id: "fatiga", grade: 2 }], {}, h, undefined, NOW);
    expect(r.level).toBe("ambar");
  });

  it("un solo ámbar sigue siendo ámbar", () => {
    expect(triage([{ id: "diarrea", grade: 2 }], {}, [], undefined, NOW).level).toBe("ambar");
  });

  it("tensión de 160/100 con dolor de cabeza es rojo; sin síntomas, ámbar", () => {
    const withHeadache = triage([{ id: "cefalea", grade: 1 }], { systolic: 165, diastolic: 98 }, [], undefined, NOW);
    expect(withHeadache.level).toBe("rojo");
    expect(withHeadache.reasons[0].rule).toBe("hta.sintomas");
    expect(triage([], { systolic: 165, diastolic: 98 }, [], undefined, NOW).level).toBe("ambar");
  });

  it("ojos amarillos, confusión y alteración de la vista son alarma", () => {
    for (const id of ["ictericia", "confusion", "vision"] as const) {
      expect(triage([{ id, grade: 1 }], {}, [], undefined, NOW).level).toBe("rojo");
    }
  });

  it("dolor en el pecho, falta de aire o confusión indican llamar al 112", () => {
    expect(triage([{ id: "dolor_toracico", grade: 1 }], {}, [], undefined, NOW).suggestedAction).toMatch(/112/);
    expect(triage([{ id: "sangrado", grade: 1 }], {}, [], undefined, NOW).suggestedAction).not.toMatch(/112/);
  });

  it("con inmunoterapia, diarrea o cansancio de grado 2 son rojo y la diarrea leve es ámbar", () => {
    const ctx = { immunotherapy: true };
    expect(triage([{ id: "diarrea", grade: 2 }], {}, [], undefined, NOW, ctx).level).toBe("rojo");
    expect(triage([{ id: "fatiga", grade: 2 }], {}, [], undefined, NOW, ctx).level).toBe("rojo");
    expect(triage([{ id: "diarrea", grade: 1 }], {}, [], undefined, NOW, ctx).level).toBe("ambar");
    expect(triage([{ id: "diarrea", grade: 1 }], {}, [], undefined, NOW).level).toBe("verde");
  });

  it("dejar tomas del tratamiento es ámbar", () => {
    const r = triage([], { missedDose: true }, [], undefined, NOW);
    expect(r.level).toBe("ambar");
    expect(r.reasons[0].rule).toBe("adherencia");
  });

  it("indica el grado anterior cuando un síntoma empeora", () => {
    const h = [{ createdAt: daysAgo(1), symptoms: [{ id: "mano_pie" as const, grade: 1 as const }] }];
    const r = triage([{ id: "mano_pie", grade: 2 }], {}, h, undefined, NOW);
    expect(r.reasons[0].text).toBe("Síndrome mano-pie grado 2, antes grado 1");
  });
});
