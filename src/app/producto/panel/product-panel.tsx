"use client";

import { LogOut, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { NursePanel } from "@/app/panel/nurse-panel";
import { KairoStoreProvider } from "@/lib/store";
import { createApiStore } from "@/lib/store/api";
import type { ProductStatus } from "../access-form";
import { NewPatientDialog } from "./new-patient";
import { PatientLinkSection } from "./patient-link";

export function ProductPanel() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [adding, setAdding] = useState(false);
  const store = useMemo(() => createApiStore({ role: "enfermeria" }), []);

  useEffect(() => {
    fetch("/api/producto/estado", { cache: "no-store" })
      .then((r) => r.json() as Promise<ProductStatus>)
      .then((s) => (s.nurse ? setReady(true) : router.replace("/producto")))
      .catch(() => router.replace("/producto"));
  }, [router]);

  async function logout() {
    await fetch("/api/producto/sesion", { method: "DELETE" });
    router.replace("/producto");
  }

  if (!ready) return <p className="p-6 text-muted">Cargando…</p>;

  const addButton = (
    <button
      onClick={() => setAdding(true)}
      className="flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-ink"
    >
      <UserPlus className="size-4" aria-hidden /> Dar de alta
    </button>
  );

  return (
    <KairoStoreProvider store={store}>
      <NursePanel
        variant="producto"
        toolbar={
          <div className="flex items-center gap-2">
            {addButton}
            <button
              onClick={logout}
              className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted hover:bg-paper"
            >
              <LogOut className="size-4" aria-hidden /> Salir
            </button>
          </div>
        }
        extra={(p) => <PatientLinkSection key={p.id} patientId={p.id} name={p.name} consentAt={p.consentAt} />}
        empty={
          <div className="mx-auto mt-16 max-w-md p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-brand">Aún no hay pacientes</h2>
            <p className="mt-2 text-muted">
              Da de alta al primer paciente. Kairo te dará un enlace personal y un código QR para que lo abra en su móvil.
            </p>
            <div className="mt-6 flex justify-center">{addButton}</div>
          </div>
        }
      />
      {adding && (
        <NewPatientDialog
          onClose={() => setAdding(false)}
          onCreated={() => store.changed()}
        />
      )}
    </KairoStoreProvider>
  );
}
