import { describe, expect, it } from "vitest";
import { buildMessages, buildPatients, buildReports } from "../demo/seed";
import { patientToFhir } from "./export";

describe("exportación HL7 FHIR", () => {
  const data = { patients: buildPatients(), reports: buildReports(), messages: buildMessages() };
  const patient = data.patients[0];
  const bundle = patientToFhir(patient, data.reports, data.messages, new Date("2026-12-08T10:00:00Z"));
  const resources = bundle.entry.map((e) => e.resource);

  it("es un Bundle de tipo collection con el paciente y su tratamiento", () => {
    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.type).toBe("collection");
    expect(resources.filter((r) => r.resourceType === "Patient")).toHaveLength(1);
    expect(resources.some((r) => r.resourceType === "MedicationStatement")).toBe(true);
  });

  it("incluye solo datos de ese paciente", () => {
    const others = data.patients.slice(1).map((p) => p.name);
    expect(others.some((name) => JSON.stringify(bundle).includes(name))).toBe(false);
  });

  it("usa id válidos y únicos, y no deja campos vacíos", () => {
    const ids = resources.map((r) => `${r.resourceType}/${r.id}`);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of resources) expect(r.id).toMatch(/^[A-Za-z0-9\-.]{1,64}$/);
    expect(JSON.stringify(bundle)).not.toMatch(/null|\[\]/);
  });

  it("cada registro lleva su nivel de prioridad", () => {
    const reports = data.reports.filter((r) => r.patientId === patient.id);
    const levels = resources.filter((r) => r.id.startsWith("prioridad-"));
    expect(levels).toHaveLength(reports.length);
  });
});
