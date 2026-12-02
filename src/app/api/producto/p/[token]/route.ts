import { patientFromToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";

/** Los datos del paciente dueño del enlace, y solo los suyos. */
export async function GET(_request: Request, ctx: RouteContext<"/api/producto/p/[token]">) {
  const patient = await patientFromToken((await ctx.params).token);
  if (!patient) return Response.json({ error: "Enlace no válido" }, { status: 404 });
  return Response.json(await productDb().forPatient(patient.id), { headers: { "Cache-Control": "no-store" } });
}
