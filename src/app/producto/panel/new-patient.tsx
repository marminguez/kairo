"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { IMMUNOTHERAPY_DRUGS, ORAL_DRUGS } from "@/lib/domain/drugs";
import type { Patient } from "@/lib/domain/types";
import { LinkCard } from "./patient-link";

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

const field = "rounded-xl border-2 border-line bg-surface p-2.5 focus:border-brand focus:outline-none";

/** Alta de un paciente. Al terminar muestra su enlace personal y el código QR. */
export function NewPatientDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    name: "",
    age: "",
    sex: "M" as "F" | "M",
    diagnosis: "Carcinoma renal avanzado",
    drugId: "sunitinib",
    coDrugIds: [] as string[],
    dose: "",
    cycleStart: today(),
    nextVisit: inDays(21),
    oncologist: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ patient: Patient; token: string } | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/producto/pacientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, age: Number(form.age) }),
      });
      const body = (await res.json()) as { patient?: Patient; token?: string; error?: string };
      if (!res.ok || !body.patient || !body.token) throw new Error(body.error ?? "No se ha podido dar de alta");
      setCreated({ patient: body.patient, token: body.token });
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido dar de alta");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="alta-titulo" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 md:p-10">
      <div className="w-full max-w-2xl rounded-2xl bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4">
          <h2 id="alta-titulo" className="font-display text-2xl font-bold text-brand">
            {created ? "Paciente dado de alta" : "Dar de alta a un paciente"}
          </h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-full p-2 hover:bg-paper">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {created ? (
          <div className="mt-5 flex flex-col gap-4">
            <LinkCard token={created.token} name={created.patient.name} />
            <button onClick={onClose} className="self-end rounded-xl bg-brand px-6 py-3 font-bold text-white hover:bg-ink">
              Listo
            </button>
          </div>
        ) : (
          <form onSubmit={save} className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-bold">Nombre o iniciales</span>
              <input required minLength={2} value={form.name} onChange={(e) => set("name", e.target.value)} className={field} />
              <span className="text-sm text-muted">Guarda solo lo necesario para identificarlo en el panel.</span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Edad</span>
              <input required type="number" min={18} max={120} value={form.age} onChange={(e) => set("age", e.target.value)} className={field} />
            </label>
            <fieldset className="flex flex-col gap-1">
              <legend className="font-bold">Sexo</legend>
              <div className="flex gap-4 pt-2">
                {(["M", "F"] as const).map((v) => (
                  <label key={v} className="flex items-center gap-2">
                    <input type="radio" name="sexo" checked={form.sex === v} onChange={() => set("sex", v)} />
                    {v === "M" ? "Hombre" : "Mujer"}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-bold">Diagnóstico</span>
              <input required value={form.diagnosis} onChange={(e) => set("diagnosis", e.target.value)} className={field} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Tratamiento oral</span>
              <select value={form.drugId} onChange={(e) => set("drugId", e.target.value)} className={field}>
                {ORAL_DRUGS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.brand})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Dosis</span>
              <input required placeholder="50 mg/día" value={form.dose} onChange={(e) => set("dose", e.target.value)} className={field} />
            </label>
            <fieldset className="md:col-span-2">
              <legend className="font-bold">Inmunoterapia asociada</legend>
              <p className="text-sm text-muted">Cambia cómo se valoran la diarrea y el cansancio.</p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {IMMUNOTHERAPY_DRUGS.map((d) => (
                  <label key={d.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.coDrugIds.includes(d.id)}
                      onChange={(e) =>
                        set("coDrugIds", e.target.checked ? [...form.coDrugIds, d.id] : form.coDrugIds.filter((x) => x !== d.id))
                      }
                    />
                    {d.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Inicio del ciclo actual</span>
              <input required type="date" value={form.cycleStart} onChange={(e) => set("cycleStart", e.target.value)} className={field} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Próxima consulta</span>
              <input required type="date" value={form.nextVisit} onChange={(e) => set("nextVisit", e.target.value)} className={field} />
            </label>
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-bold">Oncólogo u oncóloga</span>
              <input required minLength={2} placeholder="Dra. Ruiz" value={form.oncologist} onChange={(e) => set("oncologist", e.target.value)} className={field} />
            </label>
            {error && (
              <p role="alert" className="text-rojo md:col-span-2">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-3 md:col-span-2">
              <button type="button" onClick={onClose} className="rounded-xl px-5 py-3 font-bold text-muted">
                Cancelar
              </button>
              <button disabled={saving} className="rounded-xl bg-brand px-6 py-3 font-bold text-white hover:bg-ink disabled:opacity-40">
                {saving ? "Guardando…" : "Dar de alta"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
