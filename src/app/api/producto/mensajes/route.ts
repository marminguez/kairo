import { z } from "zod";
import { isNurse } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";
import { MessageBody } from "@/lib/producto/schemas";

/** Enfermería escribe al paciente. */
export async function POST(request: Request) {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  const parsed = MessageBody.extend({ patientId: z.string().min(1).max(64) }).safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return Response.json({ error: "Mensaje no válido" }, { status: 400 });
  const db = productDb();
  if (!(await db.patientById(parsed.data.patientId))) {
    return Response.json({ error: "Paciente no encontrado" }, { status: 404 });
  }
  return Response.json(await db.addMessage({ ...parsed.data, sender: "enfermeria" }));
}
