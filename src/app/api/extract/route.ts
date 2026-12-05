import { z } from "zod";
import { extractReport, type ExtractResult } from "@/lib/ai/extract-report";
import { guardAiRoute } from "@/lib/guard";

const Body = z.object({
  text: z.string().trim().min(1).max(2000),
  drugId: z.string().optional(),
});

export type ExtractResponse = ExtractResult;

/**
 * Convierte el relato del paciente en síntomas graduados.
 * La app del paciente lo usa para saber si tiene que preguntar la temperatura antes de enviar.
 * En el producto, el registro que cuenta es el que el servidor vuelve a calcular en /api/producto/p/[token]/registros.
 * La demo nunca se queda sin respuesta: sin IA, usa el extractor local.
 */
export async function POST(request: Request) {
  const blocked = guardAiRoute(request, "extract");
  if (blocked) return blocked;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Falta el texto del paciente" }, { status: 400 });
  }
  const { text, drugId } = parsed.data;
  return Response.json((await extractReport(text, drugId)) satisfies ExtractResponse);
}
