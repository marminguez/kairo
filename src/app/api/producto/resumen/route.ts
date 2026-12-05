import { z } from "zod";
import { summarizeWithAI } from "@/lib/ai/summary";
import { localSummary } from "@/lib/domain/visit-summary";
import { isNurse } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";
import type { SummaryResponse } from "@/app/api/summary/route";

const Body = z.object({ patientId: z.string().uuid() });

/**
 * Resumen previo a la consulta en el producto. Solo enfermería.
 * El servidor carga el paciente y sus registros: el navegador solo dice de qué paciente se trata.
 */
export async function POST(request: Request) {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Paciente no válido" }, { status: 400 });

  const { patients, reports } = await productDb().forPatient(parsed.data.patientId);
  const patient = patients[0];
  if (!patient) return Response.json({ error: "Paciente no encontrado" }, { status: 404 });
  const recent = reports.slice(-60);

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const s = await summarizeWithAI(patient, recent);
      return Response.json({ ...s, engine: "ia" } satisfies SummaryResponse, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      console.error("[resumen] La IA ha fallado, se usa el resumen local:", e instanceof Error ? e.message : e);
    }
  }
  return Response.json({ ...localSummary(patient, recent), engine: "local" } satisfies SummaryResponse, {
    headers: { "Cache-Control": "no-store" },
  });
}
