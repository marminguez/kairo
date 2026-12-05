import { z } from "zod";
import { askWithAI, type AskResult } from "@/lib/ai/ask";
import { getProspecto } from "@/lib/ai/prospecto";
import { DRUGS } from "@/lib/domain/drugs";
import { guardAiRoute } from "@/lib/guard";

const Body = z
  .object({
    question: z.string().trim().min(2).max(1000),
    /** Medicamento del catálogo por el que pregunta. */
    drugId: z.string().optional(),
    /** Cualquier otro medicamento, por su nombre comercial o principio activo. */
    medicine: z.string().trim().min(2).max(80).optional(),
    /** Tratamiento del paciente, como contexto. */
    patientDrugIds: z.array(z.string()).max(6).optional(),
  })
  .refine((b) => b.drugId || b.medicine, "Falta el medicamento");

export type AskResponse = AskResult;

/** Responde dudas del paciente usando solo el prospecto oficial del medicamento por el que pregunta, con citas. */
export async function POST(request: Request) {
  const blocked = guardAiRoute(request, "ask", 20);
  if (blocked) return blocked;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Falta la pregunta o el medicamento" }, { status: 400 });
  const { question, drugId, medicine, patientDrugIds } = parsed.data;
  const drug = drugId ? DRUGS[drugId] : undefined;
  const target = drug ? { drugId } : { medicine: medicine ?? drugId };

  const fallback = async (): Promise<AskResult> => {
    const doc = await getProspecto(target).catch(() => null);
    return {
      answer: doc
        ? "Ahora mismo no puedo leer el prospecto por ti. Tienes el prospecto oficial en el enlace de abajo, y tu equipo de enfermería puede resolverte la duda con seguridad."
        : "No he encontrado el prospecto oficial de ese medicamento. Comprueba el nombre tal como aparece en la caja, o pregúntaselo a tu equipo de enfermería.",
      citations: [],
      source: doc ? { title: doc.title, url: doc.url } : null,
      shouldReport: false,
    };
  };

  if (!process.env.ANTHROPIC_API_KEY) return Response.json((await fallback()) satisfies AskResponse);
  try {
    return Response.json((await askWithAI(question, target, patientDrugIds)) satisfies AskResponse);
  } catch (e) {
    console.error("[ask] Error:", e instanceof Error ? e.message : e);
    return Response.json((await fallback()) satisfies AskResponse);
  }
}
