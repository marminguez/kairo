// Exportación de un paciente de Kairo en HL7 FHIR R4 (Bundle de tipo "collection").
// Es el primer paso para integrarse con la historia clínica: los mismos datos que ve enfermería,
// en el formato estándar que entienden las plataformas de integración de los hospitales.
//
// Codificación:
// - Constantes vitales con LOINC (tensión 85354-9 con 8480-6 y 8462-4, temperatura 8310-5) y unidades UCUM.
// - Síntomas y nivel de prioridad con sistemas de códigos propios de Kairo. Pasarlos a LOINC o SNOMED CT
//   (por ejemplo, los ítems de PRO-CTCAE) queda para cuando el equipo clínico valide la correspondencia.

import { DRUGS, regimenWithDose } from "../domain/drugs";
import { SYMPTOMS } from "../domain/symptoms";
import type { Message, Patient, Report, TriageLevel } from "../domain/types";

export const FHIR_BASE = "https://kairo-zeta-umber.vercel.app/fhir";
const CS_SYMPTOM = `${FHIR_BASE}/CodeSystem/sintoma`;
const CS_LEVEL = `${FHIR_BASE}/CodeSystem/nivel-prioridad`;
const CS_KAIRO = `${FHIR_BASE}/CodeSystem/kairo`;
const LOINC = "http://loinc.org";
const UCUM = "http://unitsofmeasure.org";
const OBS_CATEGORY = "http://terminology.hl7.org/CodeSystem/observation-category";

const LEVEL_LABEL: Record<TriageLevel, string> = { verde: "Estable", ambar: "Revisar", rojo: "Atender hoy" };

type Resource = { resourceType: string; id: string } & Record<string, unknown>;

export interface FhirBundle {
  resourceType: "Bundle";
  id: string;
  type: "collection";
  timestamp: string;
  entry: { fullUrl: string; resource: Resource }[];
}

/** Los id de FHIR solo admiten letras, números, guiones y puntos, hasta 64 caracteres. */
const fid = (...parts: string[]) => parts.join("-").replace(/[^A-Za-z0-9\-.]/g, "-").slice(0, 64);

const category = (code: "survey" | "vital-signs", display: string) => [
  { coding: [{ system: OBS_CATEGORY, code, display }] },
];

export function patientToFhir(
  patient: Patient,
  reports: Report[],
  messages: Message[],
  now: Date = new Date(),
): FhirBundle {
  const pid = fid(patient.id);
  const subject = { reference: `Patient/${pid}`, display: patient.name };
  const resources: Resource[] = [];

  resources.push({
    resourceType: "Patient",
    id: pid,
    // En un hospital, aquí iría también el número de historia clínica (NHC) o el CIP del paciente.
    identifier: [{ system: `${FHIR_BASE}/sid/paciente`, value: patient.id }],
    name: [{ text: patient.name }],
    gender: patient.sex === "F" ? "female" : "male",
  });

  const drug = DRUGS[patient.drugId];
  resources.push({
    resourceType: "MedicationStatement",
    id: fid("tratamiento", patient.id),
    status: "active",
    medicationCodeableConcept: { text: regimenWithDose(patient) },
    subject,
    effectivePeriod: { start: patient.cycleStart },
    dosage: drug ? [{ text: `${patient.dose}. ${drug.schedule}.` }] : undefined,
    note: [{ text: `Oncólogo u oncóloga: ${patient.oncologist}. Próxima consulta: ${patient.nextVisit}.` }],
  });

  const sorted = [...reports].filter((r) => r.patientId === patient.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const r of sorted) {
    const at = r.createdAt;
    const method = r.engine
      ? { text: r.engine === "ia" ? "Graduado por IA (escala PRO-CTCAE / CTCAE), revisable por enfermería" : "Detectado por palabras clave (extractor local)" }
      : undefined;
    const narrativeId = fid("relato", r.id);
    const derivedFrom = r.rawText ? [{ reference: `Observation/${narrativeId}` }] : undefined;

    if (r.rawText) {
      resources.push({
        resourceType: "Observation",
        id: narrativeId,
        status: "final",
        category: category("survey", "Survey"),
        code: { coding: [{ system: CS_KAIRO, code: "relato", display: "Relato del paciente" }], text: "Relato del paciente" },
        subject,
        effectiveDateTime: at,
        valueString: r.rawText,
        note: [{ text: r.source === "voz" ? "Dictado por voz." : r.source === "texto" ? "Escrito por el paciente." : "Registro de ejemplo." }],
      });
    }

    for (const s of r.symptoms) {
      const label = SYMPTOMS[s.id]?.label ?? s.id;
      resources.push({
        resourceType: "Observation",
        id: fid("sintoma", r.id, s.id),
        status: "final",
        category: category("survey", "Survey"),
        code: { coding: [{ system: CS_SYMPTOM, code: s.id, display: label }], text: `${label} (grado 0-4)` },
        subject,
        effectiveDateTime: at,
        valueInteger: s.grade,
        method,
        derivedFrom,
        note: s.evidence ? [{ text: `Según el paciente: «${s.evidence}»` }] : undefined,
      });
    }

    const m = r.measurements;
    if (m.temperature !== undefined) {
      resources.push({
        resourceType: "Observation",
        id: fid("temperatura", r.id),
        status: "final",
        category: category("vital-signs", "Vital Signs"),
        code: { coding: [{ system: LOINC, code: "8310-5", display: "Body temperature" }], text: "Temperatura" },
        subject,
        effectiveDateTime: at,
        valueQuantity: { value: m.temperature, unit: "°C", system: UCUM, code: "Cel" },
        derivedFrom,
      });
    }
    if (m.systolic !== undefined || m.diastolic !== undefined) {
      const component = [];
      if (m.systolic !== undefined)
        component.push({
          code: { coding: [{ system: LOINC, code: "8480-6", display: "Systolic blood pressure" }] },
          valueQuantity: { value: m.systolic, unit: "mmHg", system: UCUM, code: "mm[Hg]" },
        });
      if (m.diastolic !== undefined)
        component.push({
          code: { coding: [{ system: LOINC, code: "8462-4", display: "Diastolic blood pressure" }] },
          valueQuantity: { value: m.diastolic, unit: "mmHg", system: UCUM, code: "mm[Hg]" },
        });
      resources.push({
        resourceType: "Observation",
        id: fid("tension", r.id),
        status: "final",
        category: category("vital-signs", "Vital Signs"),
        code: { coding: [{ system: LOINC, code: "85354-9", display: "Blood pressure panel with all children optional" }], text: "Tensión arterial" },
        subject,
        effectiveDateTime: at,
        component,
        derivedFrom,
      });
    }
    if (m.missedDose) {
      resources.push({
        resourceType: "Observation",
        id: fid("toma-olvidada", r.id),
        status: "final",
        category: category("survey", "Survey"),
        code: { coding: [{ system: CS_KAIRO, code: "toma-olvidada", display: "Toma del tratamiento olvidada o saltada" }] },
        subject,
        effectiveDateTime: at,
        valueBoolean: true,
        derivedFrom,
      });
    }

    // Nivel de prioridad calculado por las reglas de triaje (no por la IA), con sus motivos.
    resources.push({
      resourceType: "Observation",
      id: fid("prioridad", r.id),
      status: "final",
      category: category("survey", "Survey"),
      code: { coding: [{ system: CS_KAIRO, code: "nivel-prioridad", display: "Nivel de prioridad según reglas de triaje" }] },
      subject,
      effectiveDateTime: at,
      valueCodeableConcept: {
        coding: [{ system: CS_LEVEL, code: r.triage.level, display: LEVEL_LABEL[r.triage.level] }],
        text: LEVEL_LABEL[r.triage.level],
      },
      derivedFrom,
      note: [
        ...r.triage.reasons.map((x) => ({ text: `Motivo (${x.rule}): ${x.text}` })),
        ...(r.triage.level !== "verde" ? [{ text: `Acción sugerida según protocolo (la decide el equipo clínico): ${r.triage.suggestedAction}` }] : []),
      ],
    });
  }

  // Conversación con enfermería. Las dudas resueltas con el prospecto se quedan en la app del paciente.
  const convo = messages
    .filter((m) => m.patientId === patient.id && m.sender !== "sistema")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const msg of convo) {
    const fromPatient = msg.sender === "paciente";
    const nursing = { display: "Enfermería del hospital de día" };
    resources.push({
      resourceType: "Communication",
      id: fid("mensaje", msg.id),
      status: "completed",
      subject,
      sent: msg.createdAt,
      sender: fromPatient ? subject : nursing,
      recipient: [fromPatient ? nursing : subject],
      about: msg.reportId && sorted.some((r) => r.id === msg.reportId && r.rawText) ? [{ reference: `Observation/${fid("relato", msg.reportId)}` }] : undefined,
      payload: [{ contentString: msg.body }],
    });
  }

  return {
    resourceType: "Bundle",
    id: fid("kairo", patient.id, String(now.getTime())),
    type: "collection",
    timestamp: now.toISOString(),
    entry: resources.map((resource) => ({ fullUrl: `${FHIR_BASE}/${resource.resourceType}/${resource.id}`, resource: clean(resource) })),
  };
}

/** Quita los campos vacíos: FHIR no admite propiedades con valor undefined, null ni listas vacías. */
function clean<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clean) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined || v === null || (Array.isArray(v) && v.length === 0)) continue;
      out[k] = clean(v);
    }
    return out as T;
  }
  return value;
}
