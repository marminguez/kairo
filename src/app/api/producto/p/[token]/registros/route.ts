import { hasImmunotherapy } from "@/lib/domain/drugs";
import { triage } from "@/lib/domain/triage";
import type { SymptomEntry } from "@/lib/domain/types";
import { patientFromToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";
import { ReportBody } from "@/lib/producto/schemas";

/**
 * El paciente cuenta cómo está. El nivel de alerta se recalcula SIEMPRE en el servidor con el historial guardado:
 * lo que envía el navegador no puede cambiar el triaje.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/producto/p/[token]/registros">) {
  const patient = await patientFromToken((await ctx.params).token);
  if (!patient) return Response.json({ error: "Enlace no válido" }, { status: 404 });
  if (!patient.consentAt) return Response.json({ error: "Falta aceptar el aviso de uso" }, { status: 403 });
  const parsed = ReportBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Registro no válido" }, { status: 400 });

  const db = productDb();
  const { reports } = await db.forPatient(patient.id);
  const symptoms = parsed.data.symptoms.filter((s) => s.grade > 0) as SymptomEntry[];
  const result = triage(symptoms, parsed.data.measurements, reports, undefined, new Date(), {
    immunotherapy: hasImmunotherapy(patient),
  });
  const report = await db.addReport({
    patientId: patient.id,
    source: parsed.data.source,
    engine: parsed.data.engine,
    rawText: parsed.data.rawText,
    symptoms,
    measurements: parsed.data.measurements,
    triage: result,
  });
  return Response.json(report);
}
