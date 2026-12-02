import type { Metadata } from "next";
import { Suspense } from "react";
import { PatientEntry } from "./patient-entry";

export const metadata: Metadata = { title: "Kairo", robots: { index: false, follow: false } };

export default function PatientLinkPage() {
  return (
    <main className="flex flex-1 justify-center bg-paper md:py-8">
      <div className="w-full max-w-[420px] bg-surface md:min-h-[780px] md:rounded-[2rem] md:border md:border-line md:shadow-sm">
        <Suspense fallback={<p className="p-6 text-muted">Cargando…</p>}>
          <PatientEntry />
        </Suspense>
      </div>
    </main>
  );
}
