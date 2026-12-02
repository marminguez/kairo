import { z } from "zod";
import {
  checkAccessCode,
  endNurseSession,
  productStatus,
  startNurseSession,
  tooManyAttempts,
} from "@/lib/producto/auth";

/** Entrar con el código de acceso del centro. */
export async function POST(request: Request) {
  if (!productStatus().configured) return Response.json({ error: "El producto no está configurado" }, { status: 503 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooManyAttempts(ip)) {
    return Response.json({ error: "Demasiados intentos. Espera 15 minutos." }, { status: 429 });
  }
  const parsed = z.object({ code: z.string().min(1).max(200) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success || !checkAccessCode(parsed.data.code)) {
    return Response.json({ error: "Código de acceso incorrecto" }, { status: 401 });
  }
  await startNurseSession();
  return Response.json({ ok: true });
}

/** Salir. */
export async function DELETE() {
  await endNurseSession();
  return Response.json({ ok: true });
}
