import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand";
import { AccessForm } from "./access-form";

export const metadata: Metadata = {
  title: "Kairo · Acceso para centros",
  description: "Acceso de enfermería al seguimiento de pacientes con Kairo.",
};

export default function ProductoPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-paper px-6 py-16">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 shadow-[0_20px_50px_-30px_rgb(30_45_57/0.4)]">
        <Link href="/" aria-label="Kairo, ir a la portada" className="inline-block text-brand">
          <Logo className="h-8" />
        </Link>
        <h1 className="mt-8 font-display text-3xl font-bold text-brand">Acceso para centros</h1>
        <p className="mt-3 leading-relaxed text-muted">
          Panel de enfermería para el seguimiento real de pacientes: altas, enlace personal para cada paciente y datos que
          se guardan. Es independiente de la demo pública.
        </p>
        <Suspense fallback={<p className="mt-8 text-muted">Cargando…</p>}>
          <AccessForm />
        </Suspense>
      </div>
      <Link href="/demo" className="mt-6 text-sm font-bold text-brand underline underline-offset-4">
        ¿Buscas la demo con pacientes ficticios?
      </Link>
    </main>
  );
}
