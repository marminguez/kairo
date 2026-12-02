import { z } from "zod";
import { patientFromToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";
import { MessageBody } from "@/lib/producto/schemas";

/** El paciente escribe a su equipo, o guarda la respuesta de una duda ("sistema") en su conversación. */
export async function POST(request: Request, ctx: RouteContext<"/api/producto/p/[token]/mensajes">) {
  const patient = await patientFromToken((await ctx.params).token);
  if (!patient) return Response.json({ error: "Enlace no válido" }, { status: 404 });
  const parsed = MessageBody.extend({ sender: z.enum(["paciente", "sistema"]) }).safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return Response.json({ error: "Mensaje no válido" }, { status: 400 });
  return Response.json(await productDb().addMessage({ ...parsed.data, patientId: patient.id }));
}
