import { z } from "zod";
import { isNurse } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";

const Body = z.object({ patientId: z.string().uuid() });

/**
 * Enfermería marca el resumen de 14 días como enviado al oncólogo. Guarda la hora para que quede registrado.
 * En un hospital, aquí se entregaría el resumen en la bandeja del oncólogo de la historia clínica.
 */
export async function POST(request: Request) {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Paciente no válido" }, { status: 400 });

  const db = productDb();
  if (!(await db.patientById(parsed.data.patientId))) return Response.json({ error: "Paciente no encontrado" }, { status: 404 });
  const at = new Date().toISOString();
  await db.setSummarySent(parsed.data.patientId, at);
  return Response.json({ summarySentAt: at }, { headers: { "Cache-Control": "no-store" } });
}
