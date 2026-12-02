import { patientFromToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";

/** El paciente acepta el aviso de uso de datos e IA antes de empezar. */
export async function POST(_request: Request, ctx: RouteContext<"/api/producto/p/[token]/consentimiento">) {
  const patient = await patientFromToken((await ctx.params).token);
  if (!patient) return Response.json({ error: "Enlace no válido" }, { status: 404 });
  const at = new Date().toISOString();
  await productDb().setConsent(patient.id, at);
  return Response.json({ consentAt: at });
}
