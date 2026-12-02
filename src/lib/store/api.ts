import type { Message, Report } from "../domain/types";
import type { KairoData, KairoStore, NewMessage, NewReport } from "./types";

// Capa de datos del producto: habla con las rutas /api/producto del servidor.
// - "enfermeria": sesión con el código del centro (cookie httpOnly).
// - "paciente": enlace personal; solo ve y escribe sus propios datos.
// Sin tiempo real por WebSocket: consulta cada pocos segundos y al volver a la pestaña.

export class SessionExpiredError extends Error {}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (res.status === 401) throw new SessionExpiredError("La sesión ha caducado. Vuelve a entrar.");
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? "No se ha podido completar la operación");
  return body as T;
}

export function createApiStore(
  who: { role: "enfermeria" } | { role: "paciente"; token: string },
): KairoStore & { changed(): void } {
  const base = who.role === "paciente" ? `/api/producto/p/${encodeURIComponent(who.token)}` : "/api/producto";
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  return {
    mode: "producto",
    /** Avisa de un cambio hecho fuera de la store (p. ej. el alta de un paciente) para recargar ya. */
    changed: notify,
    load: () => call<KairoData>(who.role === "paciente" ? base : `${base}/datos`),
    async addReport(r: NewReport) {
      if (who.role !== "paciente") throw new Error("Solo el paciente registra cómo está");
      const report = await call<Report>(`${base}/registros`, {
        method: "POST",
        body: JSON.stringify({
          source: r.source === "voz" ? "voz" : "texto",
          engine: r.engine,
          rawText: r.rawText,
          symptoms: r.symptoms,
          measurements: r.measurements,
        }),
      });
      notify();
      return report;
    },
    async addMessage(m: NewMessage) {
      const message =
        who.role === "paciente"
          ? await call<Message>(`${base}/mensajes`, {
              method: "POST",
              body: JSON.stringify({ sender: m.sender === "sistema" ? "sistema" : "paciente", body: m.body, reportId: m.reportId }),
            })
          : await call<Message>(`${base}/mensajes`, {
              method: "POST",
              body: JSON.stringify({ patientId: m.patientId, body: m.body, reportId: m.reportId }),
            });
      notify();
      return message;
    },
    subscribe(onChange) {
      listeners.add(onChange);
      const timer = setInterval(() => {
        if (document.visibilityState === "visible") onChange();
      }, 4000);
      const onVisible = () => document.visibilityState === "visible" && onChange();
      document.addEventListener("visibilitychange", onVisible);
      return () => {
        listeners.delete(onChange);
        clearInterval(timer);
        document.removeEventListener("visibilitychange", onVisible);
      };
    },
    async reset() {
      throw new Error("En el producto los datos no se reinician");
    },
  };
}
