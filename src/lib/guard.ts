import "server-only";

// Protección de las rutas de IA abiertas de la demo (/api/extract, /api/ask, /api/summary).
// - Solo se aceptan peticiones hechas desde la propia web de Kairo (mismo origen).
// - Límite de peticiones por IP para evitar abusos y gasto de la API.
// Es una barrera razonable para un prototipo, no un control de acceso: el producto usa sus propias rutas
// con el enlace del paciente o la sesión de enfermería. El límite vive en memoria de cada instancia;
// en producción debe ir a un almacén compartido.

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** La petición viene de una página de la misma web (no de otra web ni de un script suelto). */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const buckets = new Map<string, { count: number; until: number }>();

/** true si esta clave ha superado `max` peticiones en la ventana. */
export function rateLimited(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const b = buckets.get(key);
  if (!b || b.until < now) {
    buckets.set(key, { count: 1, until: now + windowMs });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.until < now) buckets.delete(k);
    return false;
  }
  b.count++;
  return b.count > max;
}

/** Devuelve una respuesta de error si la petición no debe atenderse; null si puede seguir. */
export function guardAiRoute(request: Request, name: string, max = 30, windowMs = 10 * 60_000): Response | null {
  if (!isSameOrigin(request)) return Response.json({ error: "Petición no permitida" }, { status: 403 });
  if (rateLimited(`${name}:${clientIp(request)}`, max, windowMs)) {
    return Response.json({ error: "Demasiadas peticiones. Espera unos minutos." }, { status: 429 });
  }
  return null;
}
