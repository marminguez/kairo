// Funciones puras para convertir el HTML del prospecto de CIMA en texto.

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** Se queda con las secciones útiles para el paciente: de "2. Qué necesita saber" a "5. Conservación". */
export function relevantSections(text: string): string {
  // El índice del principio repite los mismos títulos: nos quedamos con la última aparición (el cuerpo).
  const last = (re: RegExp) => [...text.matchAll(re)].at(-1)?.index ?? -1;
  const start = last(/\n\s*2\.\s*Qué necesita saber antes/gi);
  const end = last(/\n\s*5\.\s*Conservación/gi);
  if (start >= 0 && end > start + 500) return text.slice(start, end).trim();
  return text;
}

/** Un resultado de la API REST de CIMA (solo los campos que usa Kairo). */
export interface CimaResult {
  nregistro: string;
  nombre: string;
  comerc?: boolean;
  docs?: { tipo: number; url?: string; urlHtml?: string }[];
}

/**
 * Elige el prospecto (documento de tipo 2, en HTML) más adecuado de una búsqueda en CIMA:
 * primero los que coinciden con la marca pedida, después los comercializados.
 */
export function pickCimaProspecto(results: CimaResult[], preferred?: string): { url: string; name: string } | null {
  const want = preferred?.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const score = (r: CimaResult) =>
    (want && r.nombre.toLowerCase().includes(want) ? 2 : 0) + (r.comerc ? 1 : 0);
  const withDoc = results
    .map((r) => ({ r, doc: r.docs?.find((d) => d.tipo === 2 && d.urlHtml) }))
    .filter((x) => x.doc)
    .sort((a, b) => score(b.r) - score(a.r));
  const best = withDoc[0];
  if (!best?.doc?.urlHtml) return null;
  const name = best.r.nombre.replace(/\s+/g, " ").trim();
  return { url: best.doc.urlHtml, name: name.charAt(0) + name.slice(1).toLowerCase() };
}
