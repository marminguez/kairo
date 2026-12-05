import { describe, expect, it } from "vitest";
import { redactIdentifiers } from "./redact";

describe("redactIdentifiers", () => {
  it("quita teléfonos españoles en varios formatos", () => {
    expect(redactIdentifiers("llamadme al 612345678")).toBe("llamadme al [teléfono]");
    expect(redactIdentifiers("mi móvil es 612 34 56 78, gracias")).toBe("mi móvil es [teléfono], gracias");
    expect(redactIdentifiers("fijo 971-123-456")).toBe("fijo [teléfono]");
    expect(redactIdentifiers("+34 612 345 678")).toBe("[teléfono]");
  });

  it("quita DNI, NIE y correos", () => {
    expect(redactIdentifiers("DNI 12345678Z")).toBe("DNI [documento]");
    expect(redactIdentifiers("NIE X1234567L")).toBe("NIE [documento]");
    expect(redactIdentifiers("escribid a antonio.garcia@correo.es")).toBe("escribid a [correo]");
  });

  it("no toca datos clínicos", () => {
    const clinical =
      "Desde ayer tengo diarrea, unas cinco veces al día, 38,4 de fiebre y la tensión a 160/100. Tomo 50 mg cada 24 horas.";
    expect(redactIdentifiers(clinical)).toBe(clinical);
    expect(redactIdentifiers("tensión 145 95 y 37.8 grados")).toBe("tensión 145 95 y 37.8 grados");
  });
});
