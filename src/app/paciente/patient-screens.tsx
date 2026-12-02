"use client";

import { ArrowLeft, CalendarDays, ChevronRight, Pill, Stethoscope } from "lucide-react";
import { useState } from "react";
import { ASKED } from "./ask-card";
import { DRUGS, regimenName } from "@/lib/domain/drugs";
import { dailyLevels, type PatientSummary } from "@/lib/domain/summary";
import type { Message, Report, TriageLevel } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

import { SYMPTOMS } from "@/lib/domain/symptoms";
import type { SymptomId } from "@/lib/domain/types";

/** Nombres llanos para devolver al paciente lo que hemos entendido, sin jerga. */
const PLAIN: Partial<Record<SymptomId, string>> = {
  mano_pie: "molestias en manos o pies",
  mucositis: "llagas en la boca",
  disgeusia: "cambios en el gusto",
  ictericia: "ojos amarillos u orina oscura",
  confusion: "confusión",
  vision: "cambios en la vista",
};

export function understood(report: Report): string[] {
  const items = report.symptoms.map((x) => PLAIN[x.id] ?? SYMPTOMS[x.id].label.toLowerCase());
  const m = report.measurements;
  if (m.systolic && m.diastolic) items.push(`tensión ${m.systolic}/${m.diastolic}`);
  if (m.temperature) items.push(`temperatura ${m.temperature.toLocaleString("es-ES")} °C`);
  if (m.feverReported && !m.temperature) items.push("fiebre");
  if (m.missedDose) items.push("que no has tomado alguna dosis");
  return items;
}

export function list(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}

/** Pantallas secundarias de la app del paciente: cita, conversaciones y calendario. */

const DATE_LONG = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" });

function daysFromToday(n: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
}

export function NextVisit({ s }: { s: PatientSummary }) {
  const when = s.daysToVisit === 0 ? "Hoy" : s.daysToVisit === 1 ? "Mañana" : `Dentro de ${s.daysToVisit} días`;
  const drug = DRUGS[s.patient.drugId];
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold">Tu próxima cita</h1>
      <div className="rounded-3xl bg-brand p-6 text-white">
        <p className="text-lg text-white/80">{when}</p>
        <p className="mt-1 font-display text-3xl leading-tight font-bold first-letter:uppercase">
          {DATE_LONG.format(daysFromToday(s.daysToVisit))}
        </p>
        <p className="mt-4 flex items-center gap-3 text-xl">
          <Stethoscope className="size-6 shrink-0" aria-hidden /> Con {s.patient.oncologist}
        </p>
      </div>
      <div className="flex items-start gap-3 rounded-2xl bg-paper p-5">
        <Pill className="mt-0.5 size-6 shrink-0 text-brand" aria-hidden />
        <p className="text-lg leading-snug">
          Llevas {s.dayOfCycle} días con {regimenName(s.patient)}.
          {drug?.schedule && <span className="mt-1 block text-muted">Pauta: {drug.schedule.toLowerCase()}.</span>}
        </p>
      </div>
      <p className="text-lg leading-snug text-muted">
        Lo que nos cuentes hasta entonces le llegará resumido a {s.patient.oncologist}, para que la consulta se
        centre en lo importante.
      </p>
    </section>
  );
}

// ── Conversaciones agrupadas por día ──

type Item = { at: string; kind: "report"; report: Report } | { at: string; kind: "message"; message: Message };

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayLabel(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d, 12);
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return "Hoy";
  if (key === yesterday) return "Ayer";
  const txt = DATE_LONG.format(date);
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

/** Todo lo ocurrido por día: lo que contó el paciente y los mensajes, del más reciente al más antiguo. */
export function groupByDay(reports: Report[], messages: Message[]): [string, Item[]][] {
  const items: Item[] = [
    ...reports.map((r) => ({ at: r.createdAt, kind: "report" as const, report: r })),
    ...messages.map((m) => ({ at: m.createdAt, kind: "message" as const, message: m })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const map = new Map<string, Item[]>();
  for (const it of items) {
    const k = dayKey(it.at);
    map.set(k, [...(map.get(k) ?? []), it]);
  }
  return [...map].sort((a, b) => b[0].localeCompare(a[0]));
}

function preview(items: Item[]) {
  const last = items.at(-1)!;
  if (last.kind === "message") return last.message.body.split("\n")[0].replace(ASKED, "Duda: ");
  const items2 = understood(last.report);
  return last.report.rawText || (items2.length ? `Nos contaste: ${list(items2)}` : PLAIN_LEVEL[last.report.triage.level].label);
}

function worst(items: Item[]): TriageLevel | null {
  const order: TriageLevel[] = ["rojo", "ambar", "verde"];
  const levels = items.flatMap((i) => (i.kind === "report" ? [i.report.triage.level] : []));
  return order.find((l) => levels.includes(l)) ?? null;
}

export function Conversations({ reports, messages, onHome }: { reports: Report[]; messages: Message[]; onHome: () => void }) {
  const days = groupByDay(reports, messages);
  const [open, setOpen] = useState<string | null>(null);
  const day = days.find(([k]) => k === open);

  if (day) {
    return (
      <section className="flex flex-col gap-5">
        <BackButton onClick={() => setOpen(null)} />
        <DayConversation label={dayLabel(day[0])} items={day[1]} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <BackButton onClick={onHome} />
      <h1 className="font-display text-3xl font-bold">Tus conversaciones</h1>
      {days.length === 0 ? (
        <p className="text-lg text-muted">Aquí verás lo que nos cuentes y lo que te responda tu enfermera.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {days.map(([k, items]) => {
            const level = worst(items);
            return (
              <li key={k}>
                <button
                  onClick={() => setOpen(k)}
                  className="flex min-h-16 w-full items-center gap-4 rounded-2xl border-2 border-line bg-surface px-4 py-3 text-left hover:border-brand"
                >
                  <span
                    aria-hidden
                    className={cn("size-3.5 shrink-0 rounded-full", level ? PLAIN_LEVEL[level].dot : "bg-line")}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold">{dayLabel(k)}</span>
                    <span className="block truncate text-base text-muted">{preview(items)}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const TIME = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" });

/** Lo que pasó un día, como un chat: lo que contó, cómo quedó registrado y lo que respondió su equipo. */
export function DayConversation({ label, items }: { label: string; items: Item[] }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">{label}</h1>
      <ul className="flex flex-col gap-3 rounded-3xl bg-paper p-4">
        {items.map((it) =>
          it.kind === "report" ? (
            <li key={`r-${it.report.id}`} className="flex flex-col items-end gap-1.5">
              {(it.report.rawText || understood(it.report).length > 0) && (
                <span className="max-w-[88%] rounded-2xl rounded-br-md bg-brand px-4 py-3 text-lg leading-snug text-white">
                  {it.report.rawText || `${list(understood(it.report)).replace(/^./, (c) => c.toUpperCase())}.`}
                </span>
              )}
              <span className="flex items-center gap-2 text-base text-muted">
                <span aria-hidden className={cn("size-3 rounded-full", PLAIN_LEVEL[it.report.triage.level].dot)} />
                {PLAIN_LEVEL[it.report.triage.level].label} · {TIME.format(new Date(it.at))}
              </span>
            </li>
          ) : it.message.sender === "sistema" && it.message.body.startsWith(ASKED) ? (
            <li key={`m-${it.message.id}`} className="flex flex-col gap-3">
              <span className="max-w-[88%] self-end rounded-2xl rounded-br-md bg-brand px-4 py-3 text-lg leading-snug text-white">
                {it.message.body.split("\n\n")[0].slice(ASKED.length)}
              </span>
              <span className="max-w-[88%] rounded-2xl rounded-bl-md bg-surface px-4 py-3 text-lg leading-snug whitespace-pre-line">
                {it.message.body.split("\n\n").slice(1).join("\n\n")}
                <span className="mt-1 block text-base text-muted">Prospecto oficial · {TIME.format(new Date(it.at))}</span>
              </span>
            </li>
          ) : (
            <li
              key={`m-${it.message.id}`}
              className={cn(
                "max-w-[88%] rounded-2xl px-4 py-3 text-lg leading-snug whitespace-pre-line",
                it.message.sender === "paciente" ? "self-end rounded-br-md bg-brand text-white" : "rounded-bl-md bg-surface",
              )}
            >
              {it.message.body}
              <span className={cn("mt-1 block text-base", it.message.sender === "paciente" ? "text-white/85" : "text-muted")}>
                {it.message.sender === "enfermeria" ? "Tu enfermera" : it.message.sender === "sistema" ? "Prospecto oficial" : "Tú"} ·{" "}
                {TIME.format(new Date(it.at))}
              </span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

const PLAIN_LEVEL: Record<TriageLevel, { label: string; dot: string }> = {
  verde: { label: "Te encontrabas bien", dot: "bg-verde text-white" },
  ambar: { label: "Tenías molestias", dot: "bg-ambar text-white" },
  rojo: { label: "Necesitaste atención", dot: "bg-rojo text-white" },
};
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const MONTH = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" });

export function StatusCalendar({ s, messages, onHome }: { s: PatientSummary; messages: Message[]; onHome: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const days = new Map(groupByDay(s.reports, messages));
  const DAYS = 28;
  const levels = dailyLevels(s.reports, DAYS);
  const first = daysFromToday(-(DAYS - 1));
  const offset = (first.getDay() + 6) % 7; // lunes = 0
  const cells: ({ date: Date; level: TriageLevel | null; today: boolean } | null)[] = [
    ...Array(offset).fill(null),
    ...levels.map((level, i) => ({ date: daysFromToday(i - (DAYS - 1)), level, today: i === DAYS - 1 })),
  ];
  const told = levels.filter(Boolean).length;

  if (open && days.get(open)) {
    return (
      <section className="flex flex-col gap-5">
        <BackButton onClick={() => setOpen(null)} />
        <DayConversation label={dayLabel(open)} items={days.get(open)!} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <BackButton onClick={onHome} />
      <h1 className="font-display text-3xl font-bold">Cómo has estado</h1>
      <p className="text-lg leading-snug">
        En las últimas 4 semanas nos has contado cómo estabas {told} {told === 1 ? "día" : "días"}.
      </p>
      <div className="rounded-3xl border-2 border-line p-4">
        <p className="mb-3 text-center text-base text-muted">
          Del {MONTH.format(first)} a hoy
        </p>
        <div className="grid grid-cols-7 gap-1.5 text-center" role="grid" aria-label="Calendario de las últimas 4 semanas">
          {WEEKDAYS.map((d) => (
            <span key={d} className="pb-1 text-base font-bold text-muted">
              {d}
            </span>
          ))}
          {cells.map((c, i) => {
            if (!c) return <span key={i} />;
            const key = dayKey(c.date.toISOString());
            const name = `${DATE_LONG.format(c.date)}: ${c.level ? PLAIN_LEVEL[c.level].label : "no nos contaste nada"}`;
            const cls = cn(
              "flex aspect-square items-center justify-center rounded-full text-base font-bold",
              c.level ? PLAIN_LEVEL[c.level].dot : "border-2 border-dashed border-line text-muted",
              c.today && "ring-3 ring-brand ring-offset-2",
            );
            return c.level && days.has(key) ? (
              <button
                key={i}
                onClick={() => setOpen(key)}
                aria-label={`${name}. Ver qué pasó`}
                className={cn(cls, "active:scale-95")}
              >
                {c.date.getDate()}
              </button>
            ) : (
              <span key={i} role="gridcell" aria-label={name} className={cls}>
                {c.date.getDate()}
              </span>
            );
          })}
        </div>
      </div>
      <ul className="flex flex-col gap-2 text-lg">
        {(["verde", "ambar", "rojo"] as TriageLevel[]).map((l) => (
          <li key={l} className="flex items-center gap-3">
            <span aria-hidden className={cn("size-5 rounded-full", PLAIN_LEVEL[l].dot)} /> {PLAIN_LEVEL[l].label}
          </li>
        ))}
        <li className="flex items-center gap-3">
          <span aria-hidden className="size-5 rounded-full border-2 border-dashed border-line" /> No nos contaste nada
        </li>
      </ul>
      <p className="flex items-start gap-3 rounded-2xl bg-paper p-4 text-lg leading-snug">
        <CalendarDays className="mt-0.5 size-6 shrink-0 text-brand" aria-hidden />
        Toca un día de color para ver qué nos contaste. El círculo marcado es hoy.
      </p>
    </section>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-12 items-center gap-2 self-start text-lg font-bold text-brand">
      <ArrowLeft className="size-6" aria-hidden /> Volver
    </button>
  );
}
