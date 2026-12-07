import { describe, expect, it } from "vitest";
import { extractLocal } from "./extract-local";

describe("extractLocal", () => {
  it("gradúa la diarrea por número de deposiciones", () => {
    const r = extractLocal("Llevo dos días con diarrea, unas 6 veces al día");
    expect(r.symptoms).toContainEqual(expect.objectContaining({ id: "diarrea", grade: 2 }));
  });

  it("detecta varios síntomas y la intensidad", () => {
    const r = extractLocal("Me escuecen mucho las palmas de las manos y estoy cansado");
    const ids = r.symptoms.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(["mano_pie", "fatiga"]));
    expect(r.symptoms.find((s) => s.id === "mano_pie")?.grade).toBe(2);
  });

  it("lee fiebre y tensión", () => {
    expect(extractLocal("Tengo fiebre, 38,4 grados").measurements.temperature).toBe(38.4);
    expect(extractLocal("La tensión me marca 165/100").measurements).toMatchObject({ systolic: 165, diastolic: 100 });
  });

  it("cansancio que impide vestirse: grado 3 (limita el autocuidado)", () => {
    const r = extractLocal("Ayer estaba cansado, pero pude salir a comprar. Hoy he tenido que sentarme a mitad de vestirme.");
    expect(r.symptoms).toContainEqual(expect.objectContaining({ id: "fatiga", grade: 3 }));
    expect(extractLocal("Estoy tan cansada que no puedo vestirme sola").symptoms).toContainEqual(
      expect.objectContaining({ id: "fatiga", grade: 3 }),
    );
  });

  it("sin síntomas devuelve listas vacías", () => {
    expect(extractLocal("Hoy me encuentro bien").symptoms).toEqual([]);
  });
});

describe("extractor local: reglas nuevas", () => {
  it("detecta tomas saltadas y ojos amarillos", () => {
    const r = extractLocal("Se me olvidó tomar la pastilla ayer y tengo los ojos amarillos");
    expect(r.measurements.missedDose).toBe(true);
    expect(r.symptoms.map((s) => s.id)).toContain("ictericia");
  });
  it("no confunde la piel amarillenta del sunitinib con ictericia", () => {
    const r = extractLocal("Tengo las manos un poco amarillas");
    expect(r.symptoms.map((s) => s.id)).not.toContain("ictericia");
  });
  it("detecta fiebre sin temperatura y respeta la negación", () => {
    expect(extractLocal("Tengo mucha fiebre").measurements.feverReported).toBe(true);
    expect(extractLocal("Tengo escalofríos desde anoche").measurements.feverReported).toBe(true);
    expect(extractLocal("No tengo fiebre, solo cansancio").measurements.feverReported).toBeUndefined();
    expect(extractLocal("Tengo fiebre, 38,2").measurements.temperature).toBe(38.2);
  });
});

describe("extractor local: casos del banco de pruebas (5 de diciembre)", () => {
  it("lee la tensión dicha a la española", () => {
    expect(extractLocal("Tengo 16 de alta y 10 de baja").measurements).toMatchObject({ systolic: 160, diastolic: 100 });
    expect(extractLocal("Me ha dado 18,4 de alta y 11 de baja").measurements).toMatchObject({ systolic: 184, diastolic: 110 });
    expect(extractLocal("La tensión me marca 16/10").measurements).toMatchObject({ systolic: 160, diastolic: 100 });
  });
  it("detecta la pastilla olvidada dicha de otras formas", () => {
    expect(extractLocal("Ayer se me olvidó la pastilla").measurements.missedDose).toBe(true);
    expect(extractLocal("Me salté la dosis de la noche").measurements.missedDose).toBe(true);
    expect(extractLocal("Me olvidé del todo de la medicación").measurements.missedDose).toBe(true);
    expect(extractLocal("Me olvidé de llamar a mi hija").measurements.missedDose).toBeUndefined();
  });
  it("entiende números con letra y rangos, y se queda con el más alto", () => {
    const g = (t: string) => extractLocal(t).symptoms.find((s) => s.id === "diarrea")?.grade;
    expect(g("Tengo diarrea, unas cuatro o cinco veces al día")).toBe(2);
    expect(g("Desde ayer tengo diarrea, unas cinco veces al día")).toBe(2);
    expect(g("Diarrea, tres veces hoy")).toBe(1);
    expect(g("Diarrea, seis o siete veces al día")).toBe(3);
    expect(g("No salgo del baño, diarrea todo el rato")).toBe(3);
  });
  it("gradúa náuseas que hacen comer menos y cansancio que no deja tenerse en pie", () => {
    expect(extractLocal("Tengo náuseas y estoy comiendo menos").symptoms).toContainEqual(
      expect.objectContaining({ id: "nauseas", grade: 2 }),
    );
    expect(extractLocal("Estoy que no me tengo en pie").symptoms).toContainEqual(
      expect.objectContaining({ id: "fatiga", grade: 3 }),
    );
  });
  it("la frase de la demo sigue dando lo mismo", () => {
    const r = extractLocal("Desde ayer tengo diarrea, unas cinco veces al día, me arden mucho las plantas de los pies y tengo 38,4 de fiebre");
    expect(r.symptoms).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "diarrea", grade: 2 }),
        expect.objectContaining({ id: "mano_pie", grade: 2 }),
      ]),
    );
    expect(r.measurements).toMatchObject({ temperature: 38.4, feverReported: true });
  });
});
