import { z } from "zod";
import { DRUGS } from "../domain/drugs";
import { SYMPTOM_IDS } from "../domain/symptoms";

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

export const ReportBody = z.object({
  source: z.enum(["voz", "texto"]),
  engine: z.enum(["ia", "local"]).optional(),
  rawText: z.string().trim().min(1).max(2000),
  symptoms: z
    .array(
      z.object({
        id: z.enum(SYMPTOM_IDS as [string, ...string[]]),
        grade: z.number().int().min(0).max(4),
        evidence: z.string().max(400).optional(),
      }),
    )
    .max(20),
  measurements: z
    .object({
      temperature: z.number().min(30).max(45).optional(),
      systolic: z.number().int().min(50).max(300).optional(),
      diastolic: z.number().int().min(30).max(200).optional(),
      missedDose: z.boolean().optional(),
      feverReported: z.boolean().optional(),
    })
    .default({}),
});

export const MessageBody = z.object({
  body: z.string().trim().min(1).max(4000),
  reportId: z.string().max(64).optional(),
});
