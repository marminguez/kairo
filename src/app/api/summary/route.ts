import { summarizeWithAI } from "@/lib/ai/summary";
import type { Patient, Report } from "@/lib/domain/types";
import { localSummary, type VisitSummary } from "@/lib/domain/visit-summary";
import { guardAiRoute } from "@/lib/guard";

export type SummaryResponse = VisitSummary & { engine: "ia" | "local" };

/**
 * Resumen previo a la consulta en la demo. El cliente envía el paciente y sus registros (modo local y Supabase de demo).
 * El producto usa /api/producto/resumen, que exige sesión de enfermería y lee los datos en el servidor.
 */
export async function POST(request: Request) {
  const blocked = guardAiRoute(request, "summary", 20);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as { patient?: Patient; reports?: Report[] } | null;
  if (!body?.patient || !Array.isArray(body.reports)) {
    return Response.json({ error: "Faltan los datos del paciente" }, { status: 400 });
  }
  const reports = body.reports.slice(-60);

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const s = await summarizeWithAI(body.patient, reports);
      return Response.json({ ...s, engine: "ia" } satisfies SummaryResponse);
    } catch (e) {
      console.error("[summary] La IA ha fallado, se usa el resumen local:", e instanceof Error ? e.message : e);
    }
  }
  return Response.json({ ...localSummary(body.patient, reports), engine: "local" } satisfies SummaryResponse);
}
