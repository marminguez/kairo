// Tipos de dominio de Kairo.
// Todo el lenguaje clínico se valida con el equipo sanitario antes de cualquier uso real.

export type TriageLevel = "verde" | "ambar" | "rojo";

/** Grado orientativo inspirado en CTCAE / PRO-CTCAE (0 = sin síntoma, 4 = potencialmente mortal). */
export type Grade = 0 | 1 | 2 | 3 | 4;

export type SymptomId =
  | "diarrea"
  | "nauseas"
  | "vomitos"
  | "fatiga"
  | "mano_pie"
  | "mucositis"
  | "inapetencia"
  | "disgeusia"
  | "cefalea"
  | "sangrado"
  | "disnea"
  | "dolor_toracico"
  | "dolor"
  | "confusion"
  | "vision"
  | "ictericia"
  | "mareo"
  | "caida"
  | "estrenimiento"
  | "piel";

export interface SymptomEntry {
  id: SymptomId;
  grade: Grade;
  /** Frase del paciente que justifica el grado (trazabilidad para el profesional). */
  evidence?: string;
}

/** Mediciones y datos que declara el paciente al contar cómo está. */
export interface Measurements {
  /** Temperatura en ºC */
  temperature?: number;
  /** Tensión arterial sistólica / diastólica en mmHg */
  systolic?: number;
  diastolic?: number;
  /** El paciente dice que ha dejado o se ha saltado tomas del tratamiento. */
  missedDose?: boolean;
  /** Dice tener fiebre o escalofríos pero no da la temperatura. */
  feverReported?: boolean;
  /**
   * Kairo no ha podido interpretar del todo el relato: es vago ("me duele", "regular") o habla de algo
   * que no sabe graduar. Nunca se queda en verde: va a enfermería para que lea el texto original.
   */
  uninterpreted?: boolean;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  sex: "F" | "M";
  diagnosis: string;
  drugId: string;
  /** Otros tratamientos oncológicos del mismo esquema (p. ej. inmunoterapia intravenosa junto al fármaco oral). */
  coDrugIds?: string[];
  dose: string;
  /** Fecha de inicio del ciclo actual (ISO yyyy-mm-dd) */
  cycleStart: string;
  /** Fecha de la próxima consulta (ISO yyyy-mm-dd) */
  nextVisit: string;
  oncologist: string;
  /** Producto: cuándo aceptó el paciente el aviso de uso de datos e IA. */
  consentAt?: string;
  /** Producto: cuándo envió enfermería el último resumen de 14 días al oncólogo. */
  summarySentAt?: string;
}

export interface Report {
  id: string;
  patientId: string;
  createdAt: string; // ISO
  source: "voz" | "texto" | "seed";
  /** Qué graduó los síntomas: la IA o el extractor local de respaldo. */
  engine?: "ia" | "local";
  rawText: string;
  symptoms: SymptomEntry[];
  measurements: Measurements;
  triage: TriageResult;
}

export type MessageSender = "paciente" | "enfermeria" | "sistema";

export interface Message {
  id: string;
  patientId: string;
  createdAt: string;
  sender: MessageSender;
  body: string;
  reportId?: string;
}

export interface TriageReason {
  level: TriageLevel;
  /** Código estable de la regla que se ha disparado (auditable). */
  rule: string;
  text: string;
}

export interface TriageResult {
  level: TriageLevel;
  reasons: TriageReason[];
  /** Acción sugerida según protocolo. Siempre la confirma un profesional. */
  suggestedAction: string;
}
