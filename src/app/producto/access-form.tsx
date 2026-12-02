"use client";

import { LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface ProductStatus {
  configured: boolean;
  storage: "supabase" | "archivo" | null;
  nurse: boolean;
}

export function AccessForm() {
  const router = useRouter();
  const [status, setStatus] = useState<ProductStatus | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetch("/api/producto/estado", { cache: "no-store" })
      .then((r) => r.json() as Promise<ProductStatus>)
      .then((s) => {
        if (s.nurse) router.replace("/producto/panel");
        else setStatus(s);
      })
      .catch(() => setError("No se ha podido conectar con Kairo."));
  }, [router]);

  async function enter(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/producto/sesion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "No se ha podido entrar");
        return;
      }
      router.push("/producto/panel");
    } finally {
      setSending(false);
    }
  }

  if (error && !status) return <p className="mt-8 text-rojo">{error}</p>;
  if (!status) return <p className="mt-8 text-muted">Cargando…</p>;

  if (!status.configured) {
    return (
      <div className="mt-8 rounded-xl bg-ambar-tint p-4 text-ambar-ink">
        <p className="font-bold">El acceso para centros no está activado en este despliegue.</p>
        <p className="mt-1 text-sm">
          Hacen falta las variables KAIRO_ACCESS_CODE y SUPABASE_SERVICE_ROLE_KEY y la migración 0004 de Supabase. Los
          pasos están en el README del repositorio.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enter} className="mt-8 flex flex-col gap-3">
      <label htmlFor="codigo" className="font-bold">
        Código de acceso del centro
      </label>
      <input
        id="codigo"
        type="password"
        autoComplete="current-password"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="rounded-xl border-2 border-line p-3 text-lg focus:border-brand focus:outline-none"
      />
      {error && (
        <p role="alert" className="text-rojo">
          {error}
        </p>
      )}
      <button
        disabled={!code || sending}
        className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-display text-lg font-bold text-white hover:bg-ink disabled:opacity-40"
      >
        <LockKeyhole className="size-5" aria-hidden /> {sending ? "Entrando…" : "Entrar"}
      </button>
      {status.storage === "archivo" && (
        <p className="text-sm text-muted">Modo local: los datos se guardan en este ordenador (.data/producto.json).</p>
      )}
    </form>
  );
}
