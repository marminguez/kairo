import { isNurse } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";

/** Todos los pacientes del centro con sus registros y mensajes de los últimos 60 días. Solo enfermería. */
export async function GET() {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  return Response.json(await productDb().all(), { headers: { "Cache-Control": "no-store" } });
}
