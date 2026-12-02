import { isNurse, newPatientToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";

/** Genera un enlace nuevo para el paciente. El anterior deja de funcionar. */
export async function POST(_request: Request, ctx: RouteContext<"/api/producto/pacientes/[id]/enlace">) {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  const { id } = await ctx.params;
  const db = productDb();
  if (!(await db.patientById(id))) return Response.json({ error: "Paciente no encontrado" }, { status: 404 });
  const { token, hash } = newPatientToken();
  await db.setTokenHash(id, hash);
  return Response.json({ token });
}
