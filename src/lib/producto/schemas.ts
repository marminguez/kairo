import { z } from "zod";
import { DRUGS } from "../domain/drugs";

// Validación de todo lo que llega a las rutas del producto.

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
const drugId = z.string().refine((id) => Boolean(DRUGS[id]), "Medicamento no reconocido");

export const NewPatientBody = z.object({
  name: z.string().trim().min(2).max(80),
  age: z.coerce.number().int().min(18).max(120),
  sex: z.enum(["F", "M"]),
  diagnosis: z.string().trim().min(3).max(160),
  drugId: drugId.refine((id) => DRUGS[id]?.route === "oral", "El tratamiento principal debe ser oral"),
  coDrugIds: z.array(drugId).max(4).default([]),
  dose: z.string().trim().min(1).max(60),
  cycleStart: date,
  nextVisit: date,
  oncologist: z.string().trim().min(2).max(80),
});

// Registro del paciente. El servidor solo se fía del texto: los síntomas, los grados y las mediciones
// los vuelve a extraer él mismo, y después calcula el semáforo. Los campos `engine`, `symptoms` y
// `measurements` se aceptan por compatibilidad con versiones anteriores de la app, pero se ignoran.
export const ReportBody = z.object({
  source: z.enum(["voz", "texto"]),
  rawText: z.string().trim().min(1).max(2000),
  engine: z.unknown().optional(),
  symptoms: z.unknown().optional(),
  measurements: z.unknown().optional(),
});

export const MessageBody = z.object({
  body: z.string().trim().min(1).max(4000),
  reportId: z.string().max(64).optional(),
});
