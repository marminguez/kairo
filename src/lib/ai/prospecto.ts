import "server-only";
import { DRUGS } from "../domain/drugs";
import { htmlToText, pickCimaProspecto, relevantSections, type CimaResult } from "./prospecto-parse";

// Descarga el prospecto oficial de CIMA (AEMPS) y lo deja como texto plano.
// - Medicamentos del catálogo: URL comprobada o, si no la hay, búsqueda en CIMA por principio activo.
// - Cualquier otro medicamento que escriba el paciente: búsqueda en CIMA por nombre y, si no, por principio activo.
// Se guarda en memoria para que solo la primera pregunta de cada medicamento espere la descarga.

const CIMA = "https://cima.aemps.es/cima/rest/medicamentos";
const cache = new Map<string, Prospecto>();

export interface Prospecto {
  title: string;
  url: string;
  text: string;
  /** Nombre con el que se ha encontrado en CIMA. */
  name: string;
}

async function searchCima(param: "nombre" | "practiv1", value: string): Promise<CimaResult[]> {
  const res = await fetch(`${CIMA}?${param}=${encodeURIComponent(value)}`, {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { resultados?: CimaResult[] };
  return data.resultados ?? [];
}

async function download(url: string): Promise<string | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const text = relevantSections(htmlToText(await res.text()));
  return text.length < 500 ? null : text;
}

/** Prospecto de un medicamento del catálogo (`drugId`) o de cualquier medicamento por su nombre (`medicine`). */
export async function getProspecto(query: { drugId?: string; medicine?: string }): Promise<Prospecto | null> {
  const drug = query.drugId ? DRUGS[query.drugId] : undefined;
  const medicine = query.medicine?.trim();
  const key = drug ? `drug:${drug.id}` : `med:${medicine?.toLowerCase()}`;
  if (!drug && !medicine) return null;
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    let url = drug?.prospectoUrl;
    let name = drug ? `${drug.brand} (${drug.name})` : medicine!;
    if (!url) {
      const results = drug
        ? await searchCima("practiv1", drug.activeIngredient)
        : [...(await searchCima("nombre", medicine!)), ...(await searchCima("practiv1", medicine!))];
      const hit = pickCimaProspecto(results, drug?.brand ?? medicine);
      if (!hit) return null;
      url = hit.url;
      if (!drug) name = hit.name;
    }
    const text = await download(url);
    if (!text) return null;
    const doc = { title: `Prospecto de ${name}, AEMPS`, url, text, name };
    cache.set(key, doc);
    return doc;
  } catch (e) {
    console.error(`[prospecto] No se ha podido obtener el prospecto de ${drug?.id ?? medicine}:`, e);
    return null;
  }
}
