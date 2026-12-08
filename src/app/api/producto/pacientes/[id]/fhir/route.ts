import { patientToFhir } from "@/lib/fhir/export";
import { isNurse } from "@/lib/producto/auth";
import { productDb } from "@/lib/producto/db";

/**
 * Exporta un paciente en HL7 FHIR R4 (Bundle). Solo enfermería.
 * El servidor lee los datos: es el mismo punto por el que se conectaría la plataforma de integración del hospital.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/producto/pacientes/[id]/fhir">) {
  if (!(await isNurse())) return Response.json({ error: "Sesión caducada" }, { status: 401 });
  const { id } = await ctx.params;
  const { patients, reports, messages } = await productDb().forPatient(id);
  const patient = patients[0];
  if (!patient) return Response.json({ error: "Paciente no encontrado" }, { status: 404 });
  return new Response(JSON.stringify(patientToFhir(patient, reports, messages), null, 2), {
    headers: {
      "Content-Type": "application/fhir+json; charset=utf-8",
      "Content-Disposition": `attachment; filename="kairo-fhir-${id}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
