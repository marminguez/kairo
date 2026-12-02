import { isNurse, newPatientToken } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";
import { NewPatientBody } from "@/lib/producto/schemas";

/** Dar de alta a un paciente. Devuelve su enlace personal, que solo se muestra esta vez. */
export async function POST(request: Request) {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  const parsed = NewPatientBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Datos no válidos" }, { status: 400 });
  }
  const { token, hash } = newPatientToken();
  const patient = await productDb().createPatient(parsed.data, hash);
  return Response.json({ patient, token });
}
