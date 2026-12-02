"use client";

import { Copy, Link2, RefreshCw } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Enlace personal del paciente con su código QR, para abrirlo en el móvil. */
export function LinkCard({ token, name, onClose }: { token: string; name: string; onClose?: () => void }) {
  const url = typeof window === "undefined" ? `/p/${token}` : `${window.location.origin}/p/${token}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#2f495d", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-xl border-2 border-brand-tint p-4">
      <h3 className="font-bold">Enlace personal de {name}</h3>
      <div className="mt-3 flex flex-wrap items-start gap-4">
        {svg && (
          <div
            role="img"
            aria-label={`Código QR del enlace de ${name}`}
            className="size-36 shrink-0 rounded-lg border border-line bg-white p-1"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">Que lo escanee con la cámara del móvil o envíaselo por un canal seguro.</p>
          <p className="mt-2 rounded-lg bg-paper p-2 font-mono text-xs break-all">{url}</p>
          <button onClick={copy} className="mt-2 flex items-center gap-1.5 text-sm font-bold text-brand">
            <Copy className="size-4" aria-hidden /> {copied ? "Copiado" : "Copiar enlace"}
          </button>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted">
        Por seguridad, Kairo no guarda el enlace y no se puede volver a mostrar. Si se pierde, genera uno nuevo: el
        anterior deja de funcionar.
      </p>
      {onClose && (
        <button onClick={onClose} className="mt-3 text-sm font-bold text-muted underline underline-offset-4">
          Ocultar
        </button>
      )}
    </div>
  );
}

/** Sección del detalle del paciente: generar un enlace nuevo. */
export function PatientLinkSection({ patientId, name, consentAt }: { patientId: string; name: string; consentAt?: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function regenerate() {
    if (!window.confirm(`Se generará un enlace nuevo para ${name} y el anterior dejará de funcionar. ¿Continuar?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/producto/pacientes/${patientId}/enlace`, { method: "POST" });
      const body = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !body.token) throw new Error(body.error ?? "No se ha podido generar el enlace");
      setToken(body.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido generar el enlace");
    } finally {
      setBusy(false);
    }
  }

  if (token) return <LinkCard token={token} name={name} onClose={() => setToken(null)} />;
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-paper px-4 py-3 text-sm">
      <span className="flex items-center gap-1.5 text-muted">
        <Link2 className="size-4" aria-hidden />
        {consentAt ? "El paciente ya usa su enlace." : "El paciente aún no ha abierto su enlace."}
      </span>
      <button onClick={regenerate} disabled={busy} className="ml-auto flex items-center gap-1.5 font-bold text-brand">
        <RefreshCw className="size-4" aria-hidden /> {busy ? "Generando…" : "Generar enlace nuevo"}
      </button>
      {error && <p className="w-full text-rojo">{error}</p>}
    </section>
  );
}
