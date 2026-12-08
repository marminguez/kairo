"use client";

import Link from "next/link";
import { Check, ClipboardList, Copy, FileJson, RotateCcw, Send } from "lucide-react";
import type { SummaryResponse } from "@/app/api/summary/route";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand";
import { DayStrip } from "@/components/day-strip";
import { LevelPill, levelBg } from "@/components/level";
import { DRUGS, regimenWithDose } from "@/lib/domain/drugs";
import { patientToFhir } from "@/lib/fhir/export";
import { sortForTriage, summarize, type PatientSummary } from "@/lib/domain/summary";
import { SYMPTOMS } from "@/lib/domain/symptoms";
import type { Message, Patient } from "@/lib/domain/types";
import { useKairo, type KairoStore } from "@/lib/store";
import { cn, relativeTime } from "@/lib/utils";

/**
 * Panel de enfermería. Lo usan la demo (datos ficticios, botón de reinicio) y el producto (datos reales,
 * alta de pacientes y enlace personal, que añade la página del producto con `toolbar` y `extra`).
 */
export function NursePanel({
  variant = "demo",
  toolbar,
  extra,
  empty,
}: {
  variant?: "demo" | "producto";
  toolbar?: ReactNode;
  extra?: (patient: Patient) => ReactNode;
  empty?: ReactNode;
} = {}) {
  const { data, error, store } = useKairo();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [arrived, setArrived] = useState<Set<string>>(new Set());
  const seen = useRef<Map<string, string> | null>(null);

  const list = useMemo(
    () => (data ? sortForTriage(data.patients.map((p) => summarize(p, data.reports))) : []),
    [data],
  );

  // Demo: reinicio discreto con Alt + Mayús + R, para que no se vea en la presentación.
  useEffect(() => {
    if (variant !== "demo" || !store) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyR") store.reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant, store]);

  // Detecta registros nuevos para iluminar la fila una vez (el momento "a tiempo").
  useEffect(() => {
    if (!data) return;
    const latestByPatient = new Map(list.map((s) => [s.patient.id, s.latest?.id ?? ""]));
    if (seen.current) {
      const fresh = [...latestByPatient].filter(([id, rid]) => rid && seen.current!.get(id) !== rid).map(([id]) => id);
      if (fresh.length) {
         
        setArrived(new Set(fresh));
        setSelectedId(fresh[0]);
        const t = setTimeout(() => setArrived(new Set()), 2000);
        seen.current = latestByPatient;
        return () => clearTimeout(t);
      }
    }
    seen.current = latestByPatient;
  }, [data, list]);

  if (error) {
    return (
      <p className="p-6 text-rojo">
        {error}{" "}
        {variant === "producto" && (
          <Link href="/producto" className="font-bold underline underline-offset-4">
            Volver a entrar
          </Link>
        )}
      </p>
    );
  }
  if (!data || !store) return <p className="p-6 text-muted">Cargando…</p>;

  const selected = list.find((s) => s.patient.id === selectedId) ?? list[0];
  const count = (pred: (s: PatientSummary) => boolean) => list.filter(pred).length;

  return (
    <div className="flex min-h-screen flex-col md:h-screen md:min-h-0 md:overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-surface px-6 py-4">
        <Logo className="h-7 text-brand" />
        <span className="text-muted">
          {variant === "demo" ? "Enfermería oncológica, hospital de día" : "Enfermería oncológica · Seguimiento de pacientes"}
        </span>
        <dl className="ml-auto flex gap-5 text-sm">
          <Stat label="Atender hoy" value={count((s) => s.level === "rojo")} dot="bg-rojo" />
          <Stat label="Revisar" value={count((s) => s.level === "ambar")} dot="bg-ambar" />
          <Stat label="Sin registrar" value={count((s) => s.level === "verde" && s.silent)} dot="bg-silencio" />
          <Stat label="Estables" value={count((s) => s.level === "verde" && !s.silent)} dot="bg-verde" />
        </dl>
        {variant === "producto" && toolbar}
      </header>

      {list.length === 0 && empty}

      <div className="grid flex-1 md:min-h-0 md:grid-cols-[minmax(0,1.4fr)_minmax(340px,1fr)]">
        <ul aria-label="Pacientes por prioridad" className="flex flex-col gap-2 p-4 md:min-h-0 md:overflow-y-auto">
          {list.map((s) => (
            <li key={s.patient.id}>
              <PatientRow
                s={s}
                active={s.patient.id === selected?.patient.id}
                arrived={arrived.has(s.patient.id)}
                onSelect={() => setSelectedId(s.patient.id)}
              />
            </li>
          ))}
          {variant === "demo" && (
            <li className="mt-2">
              <button
                onClick={() => store.reset()}
                title="Reiniciar demo (también con Alt + Mayús + R)"
                aria-label="Reiniciar demo"
                className="rounded-full p-2 text-muted opacity-40 hover:bg-surface hover:opacity-100"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
            </li>
          )}
        </ul>
        {selected && (
          <Detail
            key={selected.patient.id}
            s={selected}
            // Las dudas resueltas con el prospecto se quedan en la app del paciente; aquí solo la conversación con enfermería.
            messages={data.messages.filter((m) => m.patientId === selected.patient.id && m.sender !== "sistema")}
            store={store}
            extra={extra?.(selected.patient)}
          />
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className={cn("size-2.5 rounded-full", dot)} />
      <dt className="text-muted">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}

function PatientRow({
  s,
  active,
  arrived,
  onSelect,
}: {
  s: PatientSummary;
  active: boolean;
  arrived: boolean;
  onSelect: () => void;
}) {
  const reasons = s.latest?.triage.reasons ?? [];
  const reason =
    s.level !== "verde"
      ? reasons[0]?.text
      : s.silent
        ? `Sin registros desde hace ${s.daysSinceLast ?? "—"} días`
        : "Sin incidencias";
  const more = s.level !== "verde" && reasons.length > 1 ? reasons.length - 1 : 0;
  const drug = DRUGS[s.patient.drugId];

  return (
    <button
      onClick={onSelect}
      aria-current={active}
      className={cn(
        "grid w-full grid-cols-[6px_1fr] overflow-hidden rounded-xl border bg-surface text-left",
        active ? "border-brand" : "border-line hover:border-ink/30",
        arrived && "kairo-arrive",
      )}
    >
      <span aria-hidden className={s.level === "verde" && s.silent ? "bg-silencio" : levelBg(s.level)} />
      <span className="flex items-center gap-6 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-lg font-bold">{s.patient.name}</span>
            {s.latest && <span className="shrink-0 text-sm text-muted">{relativeTime(s.latest.createdAt)}</span>}
          </span>
          <span
            className={cn(
              "block truncate",
              s.level === "rojo" ? "font-bold text-rojo" : s.level === "ambar" ? "font-bold text-ambar-ink" : "text-muted",
            )}
          >
            {reason}
            {more > 0 && <span className="font-normal text-muted"> · +{more} más</span>}
          </span>
          <span className="block truncate text-sm text-muted">
            {drug?.name ?? s.patient.drugId} · día {s.dayOfCycle} · cita en {s.daysToVisit} días
          </span>
        </span>
        <span className="hidden xl:block">
          <DayStrip reports={s.reports} size="sm" />
        </span>
      </span>
    </button>
  );
}

const QUICK = [
  "Te llamo en un rato.",
  "Ven mañana al hospital de día.",
  "Sigue así y avísanos si empeora.",
];
// En rojo, el paciente sabe que su aviso ha llegado y a qué hora debe llamar a oncología si nadie habla con él:
// la respuesta tiene que ser inmediata.
const QUICK_ROJO = ["Te llamo ahora.", "Ven hoy al hospital de día."];

function Detail({
  s,
  messages,
  store,
  extra,
}: {
  s: PatientSummary;
  messages: Message[];
  store: KairoStore;
  extra?: ReactNode;
}) {
  const [reply, setReply] = useState("");
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [sentAt, setSentAt] = useState<string | undefined>(s.patient.summarySentAt);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const latest = s.latest;
  const producto = store.mode === "producto";

  // Demo: el envío es simulado. Producto: se guarda la hora del envío.
  async function sendSummary() {
    if (!producto) return setSentAt(new Date().toISOString());
    setSending(true);
    try {
      const res = await fetch("/api/producto/resumen/enviado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: s.patient.id }),
      });
      if (res.ok) setSentAt(((await res.json()) as { summarySentAt: string }).summarySentAt);
    } finally {
      setSending(false);
    }
  }

  // HL7 FHIR R4: en el producto lo genera el servidor; en la demo, el navegador con los datos ficticios.
  async function exportFhir() {
    let blob: Blob;
    if (producto) {
      const res = await fetch(`/api/producto/pacientes/${s.patient.id}/fhir`, { cache: "no-store" });
      if (!res.ok) return;
      blob = await res.blob();
    } else {
      blob = new Blob([JSON.stringify(patientToFhir(s.patient, s.reports, messages), null, 2)], { type: "application/fhir+json" });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kairo-fhir-${s.patient.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copySummary() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summaryText(s, summary));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Sin permiso para el portapapeles: no se marca como copiado.
    }
  }

  async function makeSummary() {
    setSummarizing(true);
    try {
      // En el producto, el servidor lee los datos del paciente; en la demo, se envían desde el navegador.
      const res = await fetch(producto ? "/api/producto/resumen" : "/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(producto ? { patientId: s.patient.id } : { patient: s.patient, reports: s.reports }),
      });
      if (res.ok) setSummary((await res.json()) as SummaryResponse);
    } finally {
      setSummarizing(false);
    }
  }

  async function sendReply() {
    if (!reply.trim()) return;
    await store.addMessage({ patientId: s.patient.id, sender: "enfermeria", body: reply.trim(), reportId: latest?.id });
    setReply("");
  }

  return (
    <aside className="flex flex-col gap-6 border-line bg-surface p-6 md:min-h-0 md:overflow-y-auto md:overscroll-contain md:border-l">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold">{s.patient.name}</h2>
          <LevelPill level={s.level} />
        </div>
        <p className="mt-1 text-muted">
          {s.patient.age} años. {s.patient.diagnosis}.
          <br />
          {regimenWithDose(s.patient)} ({DRUGS[s.patient.drugId]?.schedule}). {s.patient.oncologist}.
        </p>
      </div>

      {extra}

      {latest && latest.triage.reasons.length > 0 && (
        <section>
          <h3 className="font-bold">Por qué aparece aquí</h3>
          <ul className="mt-2 space-y-1">
            {latest.triage.reasons.map((r) => (
              <li key={r.rule} className="flex items-start gap-2">
                <span aria-hidden className={cn("mt-2 size-2 shrink-0 rounded-full", levelBg(r.level))} />
                {r.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {latest && latest.triage.level !== "verde" && (
        <section className="rounded-xl bg-paper p-4">
          <h3 className="font-bold">Acción sugerida según protocolo</h3>
          <p className="mt-1 leading-snug">{latest.triage.suggestedAction}</p>
          <p className="mt-2 text-sm text-muted">Es una sugerencia. La decisión es del equipo clínico.</p>
        </section>
      )}

      {latest?.rawText && (
        <section>
          <h3 className="font-bold">Lo que ha contado</h3>
          <blockquote className="mt-2 border-l-4 border-brand-tint pl-4 text-lg leading-snug">{latest.rawText}</blockquote>
          <p className="mt-1 text-sm text-muted">{relativeTime(latest.createdAt)}</p>
          {latest.symptoms.length > 0 && (
            <>
              <ul className="mt-3 flex flex-col gap-2">
                {latest.symptoms.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="rounded-full bg-paper px-3 py-1">
                      {SYMPTOMS[x.id].label} <strong>grado {x.grade}</strong>
                    </span>
                    {x.evidence && <span className="text-muted">por «{x.evidence}»</span>}
                  </li>
                ))}
              </ul>
              {latest.engine && (
                <p className="mt-2 text-xs text-muted">
                  {latest.engine === "ia"
                    ? "Síntomas graduados por IA según la escala PRO-CTCAE. Revísalos antes de actuar."
                    : "Síntomas detectados por palabras clave (IA no disponible). Revísalos antes de actuar."}
                </p>
              )}
            </>
          )}
        </section>
      )}

      <section>
        <h3 className="font-bold">Últimos 14 días</h3>
        <div className="mt-2">
          <DayStrip reports={s.reports} daysToVisit={s.daysToVisit} />
        </div>
        <p className="mt-2 text-sm text-muted">
          Una barra por día, la última es hoy. Verde: bien. Ámbar: revisar. Rojo: atender. Discontinua: no registró.
        </p>
        <button
          onClick={exportFhir}
          className="mt-2 flex items-center gap-1.5 text-sm font-bold text-brand underline-offset-4 hover:underline"
        >
          <FileJson className="size-4" aria-hidden /> Exportar para la historia clínica (HL7 FHIR)
        </button>
      </section>

      <section>
        {summary ? (
          <div className="rounded-xl border-2 border-brand-tint p-4">
            <h3 className="font-bold">Resumen para la consulta con {s.patient.oncologist}</h3>
            <p className="mt-2 font-bold leading-snug">{summary.headline}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 leading-snug">
              {summary.evolution.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {summary.toDiscuss.length > 0 && (
              <>
                <h4 className="mt-3 text-sm font-bold">Para tratar en consulta</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 leading-snug">
                  {summary.toDiscuss.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="mt-3 text-sm text-muted">{summary.adherence}</p>
            <p className="mt-1 text-xs text-muted">
              {summary.engine === "ia" ? "Redactado por IA a partir de los registros del paciente." : "Generado automáticamente a partir de los registros."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={sendSummary}
                disabled={sending}
                className="flex items-center gap-2 rounded-full bg-brand px-4 py-2 font-bold text-white hover:opacity-90 disabled:opacity-60"
              >
                {sentAt ? <Check className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}
                {sending ? "Enviando…" : sentAt ? `Enviado a ${s.patient.oncologist} · ${clock(sentAt)}` : `Enviar a ${s.patient.oncologist}`}
              </button>
              <button
                onClick={copySummary}
                className="flex items-center gap-2 rounded-full border-2 border-line px-4 py-2 font-bold hover:border-brand"
              >
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {copied ? "Copiado" : "Copiar para la historia clínica"}
              </button>
            </div>
            <p className="mt-2 text-xs text-muted" aria-live="polite">
              {producto
                ? `Queda registrada la hora del envío. En un hospital, el resumen llega a la bandeja de ${s.patient.oncologist} en la historia clínica.`
                : `En la demo no se envía. En un hospital, el resumen llega a la bandeja de ${s.patient.oncologist} en la historia clínica.`}
            </p>
          </div>
        ) : (
          <button
            onClick={makeSummary}
            disabled={summarizing}
            className="flex items-center gap-2 rounded-full border-2 border-line px-4 py-2 font-bold hover:border-brand disabled:opacity-60"
          >
            <ClipboardList className="size-4" aria-hidden />
            {summarizing ? "Preparando resumen…" : `Resumen de 14 días para ${s.patient.oncologist}`}
          </button>
        )}
        {!summary && sentAt && (
          <p className="mt-2 text-sm text-muted">
            Último resumen enviado a {s.patient.oncologist} {relativeTime(sentAt)}.
          </p>
        )}
      </section>

      <section className="mt-auto">
        <h3 className="font-bold">Conversación</h3>
        <ul className="mt-2 flex max-h-56 flex-col gap-2 overflow-y-auto">
          {messages.map((m) => (
            <li
              key={m.id}
              className={cn(
                "rounded-xl px-3 py-2 whitespace-pre-line",
                m.sender === "enfermeria" ? "self-end bg-brand-tint" : m.sender === "sistema" ? "border border-line text-sm" : "bg-paper",
              )}
            >
              {m.body}
              <span className="block text-xs text-muted">
                {m.sender === "sistema" ? "Respuesta automática de Kairo" : m.sender === "paciente" ? "Paciente" : "Enfermería"},{" "}
                {relativeTime(m.createdAt)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Respuestas rápidas">
          {(s.level === "rojo" ? QUICK_ROJO : QUICK).map((q) => (
            <button
              key={q}
              onClick={() => setReply(q)}
              className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-brand"
            >
              {q}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <label htmlFor="respuesta" className="sr-only">
            Responder a {s.patient.name}
          </label>
          <input
            id="respuesta"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendReply()}
            placeholder={`Escribir a ${s.patient.name.split(" ")[0]}…`}
            className="flex-1 rounded-full border border-line px-4 py-2.5 focus:border-brand focus:outline-none"
          />
          <button
            onClick={sendReply}
            disabled={!reply.trim()}
            className="flex items-center gap-2 rounded-full bg-brand px-4 font-bold text-white disabled:opacity-40"
          >
            <Send className="size-4" aria-hidden /> Enviar
          </button>
        </div>
      </section>
    </aside>
  );
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

/** Texto limpio del resumen para pegarlo en la historia clínica. */
function summaryText(s: PatientSummary, summary: SummaryResponse) {
  const p = s.patient;
  const lines = [
    `Resumen Kairo · últimos 14 días · para ${p.oncologist}`,
    `${p.name}, ${p.age} años. ${p.diagnosis}. ${regimenWithDose(p)}.`,
    "",
    summary.headline,
    "",
    "Evolución:",
    ...summary.evolution.map((e) => `- ${e}`),
  ];
  if (summary.toDiscuss.length) lines.push("", "Para tratar en consulta:", ...summary.toDiscuss.map((e) => `- ${e}`));
  lines.push(
    "",
    summary.adherence,
    "",
    `${summary.engine === "ia" ? "Redactado por IA" : "Generado automáticamente"} a partir de los registros del paciente en Kairo, ${new Date().toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}.`,
  );
  return lines.join("\n");
}
