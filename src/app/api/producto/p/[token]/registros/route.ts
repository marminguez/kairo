import { extractReport } from "@/lib/ai/extract-report";
import { hasImmunotherapy } from "@/lib/domain/drugs";
import { triage } from "@/lib/domain/triage";
import { patientFromToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";
import { ReportBody } from "@/lib/producto/schemas";
import { clientIp, rateLimited } from "@/lib/guard";

/**
 * El paciente cuenta cómo está.
 * El servidor no se fía de lo que calcula el navegador: a partir del texto, vuelve a extraer los síntomas,
 * los grados y las mediciones, y calcula el semáforo con el historial guardado.
 * Así una app manipulada no puede rebajar una alerta.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/producto/p/[token]/registros">) {
  const patient = await patientFromToken((await ctx.params).token);
  if (!patient) return Response.json({ error: "Enlace no válido" }, { status: 404 });
  if (!patient.consentAt) return Response.json({ error: "Falta aceptar el aviso de uso" }, { status: 403 });
  if (rateLimited(`registros:${patient.id}:${clientIp(request)}`, 30, 60 * 60_000)) {
    return Response.json({ error: "Demasiados registros seguidos. Si es urgente, llama al 112." }, { status: 429 });
  }
  const parsed = ReportBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Registro no válido" }, { status: 400 });

  const db = productDb();
  const { reports } = await db.forPatient(patient.id);
  const extracted = await extractReport(parsed.data.rawText, patient.drugId);
  const symptoms = extracted.symptoms.filter((s) => s.grade > 0);
  const result = triage(symptoms, extracted.measurements, reports, undefined, new Date(), {
    immunotherapy: hasImmunotherapy(patient),
  });
  const report = await db.addReport({
    patientId: patient.id,
    source: parsed.data.source,
    engine: extracted.engine,
    rawText: parsed.data.rawText,
    symptoms,
    measurements: extracted.measurements,
    triage: result,
  });
  return Response.json(report);
}
