import { describe, expect, it } from "vitest";
import { Output, toResult } from "../ai/extract-prompt";
import { extractLocal } from "./extract-local";
import { triage } from "./triage";

const level = (text: string, context = {}) => {
  const r = extractLocal(text);
  return triage(r.symptoms, r.measurements, [], undefined, new Date(), context).level;
};

describe("nunca verde por no entenderlo (backlog P0, 5 de diciembre)", () => {
  it.each([
    "Desde anoche veo el techo dar vueltas y casi me caigo al levantarme",
    "Me he caído en la cocina y me he dado un golpe en la cabeza",
    "Tengo una cosa rara en la barriga que no sé explicar",
    "Llevo tres días sin hacer de vientre y tengo la tripa hinchada",
    "Me duele",
    "Me he tomado la tensión y la tengo alta",
    "Me encuentro regular",
  ])("«%s» no sale en verde", (text) => {
    expect(level(text)).not.toBe("verde");
  });

  it("el sarpullido en varias zonas con inmunoterapia no sale en verde", () => {
    expect(level("Me ha salido un sarpullido que me pica en el pecho y los brazos", { immunotherapy: true })).not.toBe("verde");
  });

  it.each([
    "Hoy me encuentro bien, he dado un paseo",
    "Todo bien, sin novedad",
    "Hoy me encuentro bien, sin fiebre ni nada raro",
    "No tengo fiebre ni diarrea",
    "Ya no tengo llagas en la boca, se me han curado",
    "Hoy no me he tomado la temperatura, pero no me noto fiebre",
    "No he vuelto a sangrar desde la semana pasada",
  ])("«%s» sigue en verde, sin falsas alarmas", (text) => {
    const r = extractLocal(text);
    expect(r.measurements.uninterpreted).toBeUndefined();
    expect(level(text)).toBe("verde");
  });

  it("el relato sin interpretar es ámbar con su propia regla y no escala a rojo con otro ámbar", () => {
    const solo = triage([], { uninterpreted: true });
    expect(solo.level).toBe("ambar");
    expect(solo.reasons[0].rule).toBe("relato.sin_interpretar");
    const conOtro = triage([{ id: "diarrea", grade: 2 }], { uninterpreted: true });
    expect(conOtro.level).toBe("ambar");
  });

  it("la IA marca lo que no entiende y Kairo lo convierte en relato sin interpretar", () => {
    const base = { symptoms: [], temperature: null, systolic: null, diastolic: null, feverReported: false, missedDose: false };
    expect(toResult(Output.parse({ ...base, interpretation: "sin_interpretar" })).measurements.uninterpreted).toBe(true);
    // Dice que hay síntomas pero no ha graduado ninguno: tampoco se ha entendido.
    expect(toResult(Output.parse({ ...base, interpretation: "sintomas" })).measurements.uninterpreted).toBe(true);
    expect(toResult(Output.parse({ ...base, interpretation: "bien" })).measurements.uninterpreted).toBeUndefined();
  });
});

describe("extractor local: fallos graves de los casos sintéticos", () => {
  it("lee la temperatura con decimales aunque no diga fiebre", () => {
    expect(extractLocal("Tengo 37,8").measurements.temperature).toBe(37.8);
    expect(level("Tengo 37,8")).toBe("rojo");
  });
  it("lee cifras dichas con palabras", () => {
    expect(extractLocal("tengo treinta y ocho coma dos de fiebre").measurements.temperature).toBe(38.2);
    expect(extractLocal("ciento sesenta y cinco de alta y noventa y cinco de baja").measurements).toMatchObject({ systolic: 165, diastolic: 95 });
  });
  it("lee «17 con 10» como tensión", () => {
    expect(extractLocal("Me he tomado la tensión: 17 con 10").measurements).toMatchObject({ systolic: 170, diastolic: 100 });
  });
  it("no confunde una negación con un síntoma de alarma", () => {
    const ids = extractLocal("No me duele el pecho, es más bien la espalda cuando estoy mucho rato de pie").symptoms.map((s) => s.id);
    expect(ids).not.toContain("dolor_toracico");
    expect(extractLocal("Me pica la piel en el pecho").symptoms.map((s) => s.id)).not.toContain("dolor_toracico");
    expect(extractLocal("Noto como una presión en el pecho cuando subo las escaleras").symptoms.map((s) => s.id)).toContain("dolor_toracico");
  });
  it("el dolor en el pecho y la falta de aire se detectan dichos de muchas formas", () => {
    for (const text of [
      "Tengo un dolor fuerte en el pecho y me cuesta respirar",
      "Me aprieta mucho en el pecho",
      "Siento una opresión en el pecho",
      "Me duele aquí, en el centro del pecho",
    ]) {
      expect(level(text)).toBe("rojo");
      expect(extractLocal(text).symptoms.map((s) => s.id)).toContain("dolor_toracico");
    }
    expect(extractLocal("Me cuesta respirar al subir la escalera").symptoms.map((s) => s.id)).toContain("disnea");
    expect(extractLocal("No me duele el pecho").symptoms.map((s) => s.id)).not.toContain("dolor_toracico");
  });
  it("no toma «no me he tomado la temperatura» por una dosis olvidada", () => {
    expect(extractLocal("Hoy no me he tomado la temperatura").measurements.missedDose).toBeUndefined();
    expect(extractLocal("se me a olvidado la pastilla dos días").measurements.missedDose).toBe(true);
  });
  it("«no puedo ni comer y tengo diarrea» no niega la diarrea", () => {
    expect(extractLocal("Estoy fatal, no puedo ni comer y tengo diarrea").symptoms.map((s) => s.id)).toContain("diarrea");
  });
  it("«no salgo del baño» y «no paro de ir al váter» son diarrea, no una negación", () => {
    expect(extractLocal("No salgo del baño desde anoche").symptoms.map((s) => s.id)).toContain("diarrea");
    expect(extractLocal("No paro de ir al váter").symptoms.map((s) => s.id)).toContain("diarrea");
  });
  it("«casi me caigo» por mareo es mareo, no una caída", () => {
    const ids = extractLocal("Me mareo y casi me caigo").symptoms.map((s) => s.id);
    expect(ids).toContain("mareo");
    expect(ids).not.toContain("caida");
  });
});
