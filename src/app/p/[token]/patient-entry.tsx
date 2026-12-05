"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PatientApp } from "@/app/paciente/patient-app";
import { Logo } from "@/components/brand";
import type { Patient } from "@/lib/domain/types";
import { KairoStoreProvider } from "@/lib/store";
import { createApiStore } from "@/lib/store/api";
import type { KairoData } from "@/lib/store/types";

/** Entrada del paciente por su enlace personal: aviso de uso la primera vez y después su app. */
export function PatientEntry() {
  const { token } = useParams<{ token: string }>();
  const store = useMemo(() => createApiStore({ role: "paciente", token }), [token]);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [state, setState] = useState<"cargando" | "invalido" | "aviso" | "listo">("cargando");

  useEffect(() => {
    store
      .load()
      .then((d: KairoData) => {
        const p = d.patients[0];
        if (!p) return setState("invalido");
        setPatient(p);
        setState(p.consentAt ? "listo" : "aviso");
      })
      .catch(() => setState("invalido"));
  }, [store]);

  if (state === "cargando") return <p className="p-6 text-muted">Cargando…</p>;
  if (state === "invalido") {
    return (
      <div className="p-6">
        <Logo className="h-6 text-brand" />
        <h1 className="mt-6 font-display text-2xl font-bold">Este enlace no funciona</h1>
        <p className="mt-2 text-lg leading-snug text-muted">
          Puede que tu equipo haya generado uno nuevo. Pídeles tu enlace actualizado en la próxima llamada o visita.
        </p>
      </div>
    );
  }
  if (state === "aviso" && patient) {
    return <Consent token={token} name={patient.name.split(" ")[0]} onAccept={() => setState("listo")} />;
  }
  return (
    <KairoStoreProvider store={store}>
      <PatientApp patientId={patient!.id} />
    </KairoStoreProvider>
  );
}

function Consent({ token, name, onAccept }: { token: string; name: string; onAccept: () => void }) {
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function accept() {
    setSaving(true);
    setError(false);
    const res = await fetch(`/api/producto/p/${encodeURIComponent(token)}/consentimiento`, { method: "POST" }).catch(() => null);
    setSaving(false);
    if (res?.ok) onAccept();
    else setError(true);
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <Logo className="h-6 text-brand" />
      <div>
        <h1 className="font-display text-3xl font-bold">Hola, {name}</h1>
        <p className="mt-2 text-lg leading-snug text-muted">
          Tu equipo de enfermería te ha dado acceso a Kairo para que les cuentes cómo estás entre consultas.
        </p>
      </div>
      <ul className="flex flex-col gap-3 text-lg leading-snug">
        <li>
          <strong>Qué se guarda:</strong> lo que nos cuentes, las mediciones que nos des (temperatura, tensión) y los
          mensajes con tu equipo.
        </li>
        <li>
          <strong>Quién lo ve:</strong> solo tu equipo de enfermería y oncología.
        </li>
        <li>
          <strong>Uso de inteligencia artificial:</strong> una IA ordena lo que cuentas y responde tus dudas solo con el
          prospecto oficial. No recibe tu nombre y no decide nada: tu equipo lo revisa siempre.
        </li>
        <li>
          <strong>Si dictas por voz:</strong> tu navegador convierte la voz en texto (en Chrome, en servidores de
          Google). Si lo prefieres, escribe.
        </li>
        <li>
          <strong>Tus derechos:</strong> puedes dejar de usar Kairo cuando quieras y pedir ver, corregir o borrar tus
          datos.
        </li>
        <li>
          <strong>No es un servicio de urgencias:</strong> si tienes dolor en el pecho, te falta el aire o sangras, llama
          al 112.
        </li>
      </ul>
      <label className="flex items-start gap-3 rounded-2xl border-2 border-line p-4 text-lg">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1.5 size-5" />
        He leído el aviso y quiero usar Kairo.
      </label>
      {error && <p className="text-rojo">No se ha podido guardar. Inténtalo de nuevo.</p>}
      <button
        onClick={accept}
        disabled={!checked || saving}
        className="rounded-full bg-brand py-4 text-lg font-bold text-white disabled:opacity-40"
      >
        {saving ? "Guardando…" : "Empezar"}
      </button>
      <Link href="/aviso" className="text-center font-bold text-brand underline underline-offset-4">
        Más información sobre la IA y tus datos
      </Link>
    </div>
  );
}
