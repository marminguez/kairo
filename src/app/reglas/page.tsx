import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";
import { DEFAULT_CONFIG, RULES } from "@/lib/domain/triage";
import type { TriageLevel } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Kairo · Las reglas del semáforo",
  description: "Las reglas fijas y auditables que deciden el nivel de alerta de Kairo, con la fuente de cada una.",
};

const LEVEL: Record<TriageLevel, { label: string; chip: string }> = {
  rojo: { label: "Atender hoy", chip: "bg-rojo-tint text-rojo" },
  ambar: { label: "Revisar en 24 h", chip: "bg-ambar-tint text-ambar-ink" },
  verde: { label: "Estable", chip: "bg-verde-tint text-verde" },
};

// Página pública generada a partir del mismo código que ejecuta el motor de triaje (RULES en lib/domain/triage.ts).
export default function ReglasPage() {
  const c = DEFAULT_CONFIG;
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-6">
        <header className="pt-8 pb-10">
          <p className="font-bold text-muted">Las reglas</p>
          <h1 className="mt-2 max-w-[24ch] font-display text-4xl leading-[1.08] font-bold tracking-tight text-brand md:text-5xl">
            La IA gradúa. Estas reglas deciden el nivel de alerta.
          </h1>
          <p className="mt-6 max-w-[64ch] text-lg leading-relaxed">
            Son fijas, auditables y configurables por cada servicio. Siguen la herramienta de triaje telefónico de la
            Sociedad de Enfermería Oncológica del Reino Unido (UKONS), los grados CTCAE y las fichas técnicas de los
            fármacos. El nivel final es el más alto de todos los motivos, y la decisión siempre es del profesional.
          </p>
          <p className="mt-4 max-w-[64ch] text-muted">
            Umbrales por defecto: fiebre desde {String(c.feverC).replace(".", ",")} ºC, temperatura baja por debajo de{" "}
            {c.hypothermiaC} ºC, tensión de {c.bpAmber.systolic}/{c.bpAmber.diastolic} y {c.bpRed.systolic}/
            {c.bpRed.diastolic} mmHg, persistencia de {c.persistenceDays} días y escalado con {c.amberEscalation} ámbar. Son
            orientativos y cada servicio debe validarlos antes de usarlos con pacientes.
          </p>
        </header>

        <ol className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {RULES.map((r) => (
            <li key={r.code} className="grid gap-3 p-6 md:grid-cols-[10rem_1fr] md:gap-8">
              <div className="flex flex-wrap items-start gap-2">
                <span className={cn("rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap", LEVEL[r.level].chip)}>
                  {LEVEL[r.level].label}
                </span>
                {r.isNew && <span className="rounded-full bg-brand-tint px-3 py-1 text-sm font-bold text-brand">Nueva</span>}
              </div>
              <div>
                <h2 className="font-display text-xl leading-snug font-bold">{r.title}</h2>
                <p className="mt-2 leading-relaxed text-muted">{r.detail}</p>
                {r.sources.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm">
                    {r.sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url} className="text-brand underline underline-offset-4">
                          {s.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 font-mono text-xs text-muted">regla: {r.code}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 pb-4 text-sm text-muted">
          Esta página se genera a partir del mismo código que aplica el motor de triaje, así que siempre coincide con lo
          que hace Kairo.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
